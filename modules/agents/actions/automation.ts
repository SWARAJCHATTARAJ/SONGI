"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { ActionResult } from "@/modules/agents/actions";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import {
  generateWebhookSecret,
  hashWebhookSecret,
} from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";

async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user?.id ?? null;
}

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
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not load webhook info.",
      code: "INTERNAL",
    };
  }
}

export async function regenerateWebhookSecretAction(
  agentId: string
): Promise<ActionResult<{ secret: string; secretPrefix: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not regenerate webhook secret.",
      code: "INTERNAL",
    };
  }
}

export async function listAgentRunsAction(
  agentId: string
): Promise<ActionResult<RunDto[]>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not load runs.",
      code: "INTERNAL",
    };
  }
}

export async function getLatestNodeStatusesAction(
  agentId: string
): Promise<ActionResult<LatestNodeStatusDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not load node statuses.",
      code: "INTERNAL",
    };
  }
}

export async function rerunWithSameInputAction(
  agentId: string,
  sourceRunId: string
): Promise<ActionResult<{ runId: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const [agentRow, sourceRun] = await Promise.all([
      prisma.agent.findFirst({ where: { id: agentId, userId } }),
      prisma.run.findFirst({ where: { id: sourceRunId, agentId, userId } }),
    ]);

    if (!agentRow || !sourceRun) {
      return { ok: false, error: "Run not found", code: "NOT_FOUND" };
    }

    const agent = parseAgentRecord(agentRow);
    const validation = validateCanvasGraph(agent.canvas);
    if (!validation.valid) {
      return {
        ok: false,
        error: `Workflow invalid: ${validation.errors.join(" ")}`,
        code: "VALIDATION",
      };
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
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Re-run failed.",
      code: "INTERNAL",
    };
  }
}
