import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toJsonValue } from "@/lib/json";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import type { AgentStreamEvent } from "@/modules/playground/lib/stream-client";
import { classifyLlmError } from "@/modules/runtime/lib/llm-errors";
import { checkUserRunRateLimit } from "@/modules/runtime/lib/rate-limit";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import {
  messageMetadataSchema,
  runAgentRequestSchema,
  toolEventsSchema,
} from "@/modules/workflows/lib/schema";

export const maxDuration = 60;

function formatSse(event: AgentStreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ agentid: string }> }
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const { agentid } = await context.params;

    const rateLimit = await checkUserRunRateLimit(userId);
    if (!rateLimit.allowed) {
      const waitMinutes = Math.max(
        1,
        Math.ceil(rateLimit.retryAfterSeconds / 60)
      );
      return NextResponse.json(
        {
          error: `Rate limit reached (${rateLimit.limit} runs per window). Try again in about ${waitMinutes} min.`,
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
            "X-RateLimit-Limit": String(rateLimit.limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
          },
        }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsedBody = runAgentRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const agentRow = await prisma.agent.findFirst({
      where: { id: agentid, userId },
    });

    if (!agentRow) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    const agent = parseAgentRecord(agentRow);
    const graphValidation = validateCanvasGraph(agent.canvas);
    if (!graphValidation.valid) {
      return NextResponse.json(
        {
          error: `Workflow graph is invalid: ${graphValidation.errors.join(" ")}`,
        },
        { status: 400 }
      );
    }

    const bodyData = parsedBody.data;
    const isResume = "resume" in bodyData;

    let conversationId = bodyData.conversationId;
    let existingTitle = "";
    if (conversationId) {
      const existingConversation = await prisma.conversation.findFirst({
        where: { id: conversationId, agentId: agent.id, userId },
        select: { id: true, title: true },
      });
      if (!existingConversation) {
        return NextResponse.json(
          { error: "Conversation not found" },
          { status: 404 }
        );
      }
      existingTitle = existingConversation.title;
    } else if (!isResume) {
      const title = bodyData.message.trim().slice(0, 60) || "Conversation";
      const createdConversation = await prisma.conversation.create({
        data: {
          agentId: agent.id,
          userId,
          title,
        },
      });
      conversationId = createdConversation.id;
      existingTitle = title;
    } else {
      return NextResponse.json(
        { error: "conversationId is required when resuming an approval." },
        { status: 400 }
      );
    }

    const priorMessages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: "asc" },
      select: { role: true, content: true },
    });

    if (
      !isResume &&
      priorMessages.length === 0 &&
      (!existingTitle || existingTitle === "New conversation")
    ) {
      const autoTitle = bodyData.message.trim().slice(0, 60);
      if (autoTitle) {
        await prisma.conversation.update({
          where: { id: conversationId },
          data: { title: autoTitle },
        });
      }
    }

    if (!isResume) {
      await prisma.message.create({
        data: {
          conversationId,
          role: "user",
          content: bodyData.message,
          toolEvents: [],
          metadata: {},
        },
      });
    } else {
      await prisma.message.create({
        data: {
          conversationId,
          role: "user",
          content: bodyData.resume.approved ? "Approved" : "Rejected",
          toolEvents: [],
          metadata: {},
        },
      });
    }

    const encoder = new TextEncoder();
    const activeConversationId = conversationId;
    const threadId = isResume
      ? bodyData.resume.threadId
      : `${activeConversationId}-${Date.now().toString(36)}`;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        // The browser may have gone away (Stop, closed tab); sending is then a no-op.
        const send = (event: AgentStreamEvent) => {
          if (request.signal.aborted) return;
          try {
            controller.enqueue(encoder.encode(formatSse(event)));
          } catch {
            // stream already closed
          }
        };

        send({ type: "meta", conversationId: activeConversationId });

        try {
          const result = await runAgentWorkflow({
            agentId: agent.id,
            canvas: agent.canvas,
            userId,
            userMessage: isResume ? undefined : bodyData.message,
            history: priorMessages,
            triggerType: "chat",
            threadId,
            resume: isResume ? bodyData.resume : undefined,
            emit: (ev) => send(ev),
            signal: request.signal,
          });

          const validatedToolEvents = toolEventsSchema.parse(result.toolEvents);

          if (result.interrupted) {
            const pendingMeta = messageMetadataSchema.parse({
              nodeSegments: result.nodeSegments,
              pendingApproval: {
                threadId: result.interrupted.threadId,
                nodeId: result.interrupted.nodeId,
                label: result.interrupted.label,
                prompt: result.interrupted.prompt,
                resolved: false,
              },
            });

            await prisma.message.create({
              data: {
                conversationId: activeConversationId,
                role: "assistant",
                content:
                  result.content ||
                  `Waiting for approval: ${result.interrupted.prompt}`,
                toolEvents: toJsonValue(validatedToolEvents),
                metadata: toJsonValue(pendingMeta),
              },
            });

            await prisma.conversation.update({
              where: { id: activeConversationId },
              data: { updatedAt: new Date() },
            });

            send({
              type: "interrupt",
              conversationId: activeConversationId,
              threadId: result.interrupted.threadId,
              nodeId: result.interrupted.nodeId,
              label: result.interrupted.label,
              prompt: result.interrupted.prompt,
            });
            return;
          }

          const doneMeta = messageMetadataSchema.parse({
            nodeSegments: result.nodeSegments,
          });

          const savedAssistant = await prisma.message.create({
            data: {
              conversationId: activeConversationId,
              role: "assistant",
              content: result.content,
              toolEvents: toJsonValue(validatedToolEvents),
              metadata: toJsonValue(doneMeta),
            },
          });

          await prisma.conversation.update({
            where: { id: activeConversationId },
            data: { updatedAt: new Date() },
          });

          send({
            type: "done",
            conversationId: activeConversationId,
            messageId: savedAssistant.id,
            content: result.content,
            toolEvents: validatedToolEvents,
            nodeSegments: result.nodeSegments,
          });
        } catch (error) {
          const classified = classifyLlmError(error);
          send({
            type: "error",
            error: classified.userMessage,
            code: classified.code,
            retryable: classified.retryable,
            retryAfterSeconds: classified.retryAfterSeconds,
          });
        } finally {
          try {
            controller.close();
          } catch {
            // already closed by the client
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
