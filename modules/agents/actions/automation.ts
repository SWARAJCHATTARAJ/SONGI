"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { withUser } from "@/lib/session";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import { checkUserRunRateLimit } from "@/modules/runtime/lib/rate-limit";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import {
  generateWebhookSecret,
  hashWebhookSecret,
} from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";

export type WebhookInfoDto = {
  agentId: string;
  exists: boolean;
  enabled: boolean;
  secretPrefix: string | null;
  updatedAt: string | null;
};

export type NodeRunDto = {
  id: string;
  runId: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: string;
  input: string;
  output: string;
  error: string | null;
  durationMs: number;
  tokens: number;
  order: number;
  createdAt: string;
};

export type RunDto = {
  id: string;
  agentId: string;
  triggerType: string;
  status: string;
  input: string;
  output: string;
  error: string | null;
  tokens: number;
  startedAt: string;
  finishedAt: string | null;
  nodeRuns: NodeRunDto[];
};

export type LatestNodeStatusDto = Record<
  string,
  {
    runId: string;
    nodeId: string;
    nodeName: string;
    nodeType: string;
    status: string;
    input: string;
    output: string;
    error: string | null;
    durationMs: number;
    tokens: number;
    createdAt: string;
  }
>;

export async function getWebhookInfoAction(
  agentId: string
): Promise<ActionResult<WebhookInfoDto>> {
  return withUser("Could not load webhook info.", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const hook = await prisma.agentWebhook.findUnique({
      where: { agentId },
      select: { enabled: true, secretPrefix: true, updatedAt: true },
    });

    return {
      ok: true,
      data: {
        agentId,
        exists: Boolean(hook),
        enabled: hook?.enabled ?? false,
        secretPrefix: hook?.secretPrefix ?? null,
        updatedAt: hook?.updatedAt.toISOString() ?? null,
      },
    };
  });
}

export async function regenerateWebhookSecretAction(
  agentId: string
): Promise<ActionResult<{ secret: string; secretPrefix: string }>> {
  return withUser("Could not regenerate webhook secret.", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const secret = generateWebhookSecret();
    const secretHash = hashWebhookSecret(secret);
    const secretPrefix = `${secret.slice(0, 6)}••••`;

    await prisma.agentWebhook.upsert({
      where: { agentId },
      create: {
        agentId,
        userId,
        secretHash,
        secretPrefix,
        enabled: true,
      },
      update: {
        secretHash,
        secretPrefix,
        enabled: true,
      },
    });

    revalidatePath(`/agents/${agentId}/builder`);
    return { ok: true, data: { secret, secretPrefix } };
  });
}

export async function listAgentRunsAction(
  agentId: string
): Promise<ActionResult<RunDto[]>> {
  return withUser("Could not load runs.", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const rows = await prisma.run.findMany({
      where: { agentId, userId },
      orderBy: { startedAt: "desc" },
      take: 50,
      include: {
        nodeRuns: {
          orderBy: { order: "asc" },
        },
      },
    });

    return {
      ok: true,
      data: rows.map((r) => ({
        id: r.id,
        agentId: r.agentId,
        triggerType: r.triggerType,
        status: r.status,
        input: r.input,
        output: r.output,
        error: r.error,
        tokens: r.tokens,
        startedAt: r.startedAt.toISOString(),
        finishedAt: r.finishedAt?.toISOString() ?? null,
        nodeRuns: r.nodeRuns.map((nr) => ({
          id: nr.id,
          runId: nr.runId,
          nodeId: nr.nodeId,
          nodeName: nr.nodeName,
          nodeType: nr.nodeType,
          status: nr.status,
          input: nr.input,
          output: nr.output,
          error: nr.error,
          durationMs: nr.durationMs,
          tokens: nr.tokens,
          order: nr.order,
          createdAt: nr.createdAt.toISOString(),
        })),
      })),
    };
  });
}

export async function getLatestNodeStatusesAction(
  agentId: string
): Promise<ActionResult<LatestNodeStatusDto>> {
  return withUser("Could not load node statuses.", async (userId) => {
    const latestRun = await prisma.run.findFirst({
      where: { agentId, userId },
      orderBy: { startedAt: "desc" },
      include: {
        nodeRuns: {
          orderBy: { order: "asc" },
        },
      },
    });

    if (!latestRun) {
      return { ok: true, data: {} };
    }

    const map: LatestNodeStatusDto = {};
    for (const nr of latestRun.nodeRuns) {
      map[nr.nodeId] = {
        runId: latestRun.id,
        nodeId: nr.nodeId,
        nodeName: nr.nodeName,
        nodeType: nr.nodeType,
        status: nr.status,
        input: nr.input,
        output: nr.output,
        error: nr.error,
        durationMs: nr.durationMs,
        tokens: nr.tokens,
        createdAt: nr.createdAt.toISOString(),
      };
    }

    return { ok: true, data: map };
  });
}

export async function rerunWithSameInputAction(
  agentId: string,
  sourceRunId: string
): Promise<ActionResult<{ runId: string }>> {
  return withUser("Re-run failed.", async (userId) => {
    const [agentRow, sourceRun] = await Promise.all([
      prisma.agent.findFirst({ where: { id: agentId, userId } }),
      prisma.run.findFirst({ where: { id: sourceRunId, agentId, userId } }),
    ]);

    if (!agentRow || !sourceRun) {
      return fail("NOT_FOUND", "Run not found");
    }

    const agent = parseAgentRecord(agentRow);
    const validation = validateCanvasGraph(agent.canvas);
    if (!validation.valid) {
      return fail("VALIDATION", `Workflow invalid: ${validation.errors.join(" ")}`);
    }

    const rate = await checkUserRunRateLimit(userId);
    if (!rate.allowed) {
      return fail("RATE_LIMITED", "Run rate limit reached. Try again later.");
    }

    let parsedPayload: unknown = sourceRun.input;
    try {
      parsedPayload = JSON.parse(sourceRun.input);
    } catch {
      parsedPayload = sourceRun.input;
    }

    const triggerType =
      sourceRun.triggerType === "webhook" || sourceRun.triggerType === "schedule"
        ? sourceRun.triggerType
        : "chat";

    const result = await runAgentWorkflow({
      agentId: agent.id,
      canvas: agent.canvas,
      userId,
      userMessage: triggerType === "chat" ? sourceRun.input : undefined,
      history: [],
      triggerType,
      triggerPayload: triggerType === "chat" ? {} : parsedPayload,
    });

    revalidatePath(`/agents/${agentId}/runs`);
    return { ok: true, data: { runId: result.runId ?? sourceRunId } };
  });
}
