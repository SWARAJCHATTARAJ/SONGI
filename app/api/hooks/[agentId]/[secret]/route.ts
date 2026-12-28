import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import { consumeRateLimit } from "@/modules/runtime/lib/rate-limit";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import { createRunRecord, finalizeRunRecord } from "@/modules/runtime/lib/run-history";
import { verifyWebhookSecret } from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";

export const maxDuration = 60;

const MAX_WEBHOOK_BYTES = 100 * 1024; // 100 KB

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string; secret: string }> }
) {
  try {
    const { agentId, secret } = await context.params;
    if (!agentId || !secret) {
      return NextResponse.json({ error: "Invalid webhook URL" }, { status: 400 });
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type must be application/json" },
        { status: 415 }
      );
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const len = Number(contentLengthHeader);
      if (Number.isFinite(len) && len > MAX_WEBHOOK_BYTES) {
        return NextResponse.json(
          { error: "Webhook payload exceeds 100 KB limit" },
          { status: 413 }
        );
      }
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_WEBHOOK_BYTES) {
      return NextResponse.json(
        { error: "Webhook payload exceeds 100 KB limit" },
        { status: 413 }
      );
    }

    let payload: unknown;
    try {
      payload = rawText.trim() ? JSON.parse(rawText) : {};
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const webhook = await prisma.agentWebhook.findUnique({
      where: { agentId },
      include: { agent: true },
    });

    if (
      !webhook ||
      !webhook.enabled ||
      !verifyWebhookSecret(secret, webhook.secretHash)
    ) {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
    }

    const env = getEnv();
    const rate = await consumeRateLimit({
      key: `hook:${agentId}`,
      limit: env.HOOK_RATE_LIMIT_MAX,
      windowMs: env.HOOK_RATE_LIMIT_WINDOW_MS,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Webhook rate limit exceeded",
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const agent = parseAgentRecord(webhook.agent);
    if (!agent.publishedCanvas) {
      return NextResponse.json(
        { error: "Agent must be published before triggers can run." },
        { status: 409 }
      );
    }

    const execCanvas = agent.publishedCanvas;
    const validation = validateCanvasGraph(execCanvas);
    if (!validation.valid) {
      return NextResponse.json(
        { error: `Published workflow is invalid: ${validation.errors.join(" ")}` },
        { status: 400 }
      );
    }

    const triggerNode = execCanvas.nodes.find((n) => n.type === "trigger");
    if (
      triggerNode &&
      triggerNode.type === "trigger" &&
      triggerNode.data.triggerType !== "webhook"
    ) {
      return NextResponse.json(
        { error: "Agent trigger is not configured for webhooks" },
        { status: 400 }
      );
    }

    // Run as the agent's owner; never read identity from payload
    const ownerUserId = webhook.userId;
    const runId = await createRunRecord({
      agentId: agent.id,
      userId: ownerUserId,
      triggerType: "webhook",
      input: payload,
    });

    after(async () => {
      try {
        await runAgentWorkflow({
          agentId: agent.id,
          canvas: execCanvas,
          userId: ownerUserId,
          history: [],
          triggerType: "webhook",
          triggerPayload: payload,
          existingRunId: runId,
        });
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Webhook run failed";
        await finalizeRunRecord({
          runId,
          status: "failed",
          output: "",
          error: msg,
        }).catch(() => undefined);
      }
    });

    return NextResponse.json(
      { runId, status: "running" },
      { status: 202 }
    );
  } catch (error) {
    // Unauthenticated endpoint: log the detail, never return it to the caller.
    console.error("Webhook handler failed", error);
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 }
    );
  }
}
