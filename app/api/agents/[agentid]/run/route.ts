import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import type { AgentStreamEvent } from "@/modules/playground/lib/stream-client";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import {
  runAgentRequestSchema,
  toolEventsSchema,
} from "@/modules/workflows/lib/schema";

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

    let conversationId = parsedBody.data.conversationId;
    if (conversationId) {
      const existingConversation = await prisma.conversation.findFirst({
        where: { id: conversationId, agentId: agent.id, userId },
        select: { id: true },
      });
      if (!existingConversation) {
        return NextResponse.json(
          { error: "Conversation not found" },
          { status: 404 }
        );
      }
    } else {
      const title = parsedBody.data.message.slice(0, 60);
      const createdConversation = await prisma.conversation.create({
        data: {
          agentId: agent.id,
          userId,
          title,
        },
      });
      conversationId = createdConversation.id;
    }

    const priorMessages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: "asc" },
      select: { role: true, content: true },
    });

    await prisma.message.create({
      data: {
        conversationId,
        role: "user",
        content: parsedBody.data.message,
        toolEvents: [],
      },
    });

    const encoder = new TextEncoder();
    const activeConversationId = conversationId;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: AgentStreamEvent) => {
          controller.enqueue(encoder.encode(formatSse(event)));
        };

        send({ type: "meta", conversationId: activeConversationId });

        try {
          const result = await runAgentWorkflow({
            canvas: agent.canvas,
            userId,
            userMessage: parsedBody.data.message,
            history: priorMessages,
            emit: (ev) => send(ev),
          });

          const validatedToolEvents = toolEventsSchema.parse(result.toolEvents);

          const savedAssistant = await prisma.message.create({
            data: {
              conversationId: activeConversationId,
              role: "assistant",
              content: result.content,
              toolEvents: JSON.parse(
                JSON.stringify(validatedToolEvents)
              ) as Prisma.InputJsonValue,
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
          });
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Failed to run agent workflow";
          send({ type: "error", error: message });
        } finally {
          controller.close();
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
