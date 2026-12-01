import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { parseAgentRecord } from "@/modules/agents/lib/serializers";
import { runAgentWorkflow } from "@/modules/runtime/lib/run-agent";
import {
  claimDueSchedules,
  releaseAndAdvanceSchedule,
} from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";

export const maxDuration = 60;

function verifyCronSecret(request: Request): boolean {
  const expected = getEnv().CRON_SECRET;
  if (!expected) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const customHeader = request.headers.get("x-cron-secret")?.trim() ?? "";
  const provided = bearer || customHeader;
  if (!provided) return false;

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleCronTick(request: Request) {
  if (!getEnv().CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const claimed = await claimDueSchedules(now, 15);
  const results: Array<{ scheduleId: string; agentId: string; runId?: string; status: string }> = [];

  for (const sched of claimed) {
    try {
      const agentRow = await prisma.agent.findFirst({
        where: { id: sched.agentId, userId: sched.userId },
      });
      if (!agentRow) {
        await releaseAndAdvanceSchedule({
          scheduleId: sched.id,
          cronExpression: sched.cronExpression,
          timezone: sched.timezone,
          ranAt: now,
        });
        results.push({
          scheduleId: sched.id,
          agentId: sched.agentId,
          status: "skipped_missing_agent",
        });
        continue;
      }

      const agent = parseAgentRecord(agentRow);
      if (!agent.publishedCanvas) {
        await releaseAndAdvanceSchedule({
          scheduleId: sched.id,
          cronExpression: sched.cronExpression,
          timezone: sched.timezone,
          ranAt: now,
        });
        results.push({
          scheduleId: sched.id,
          agentId: sched.agentId,
          status: "skipped_unpublished",
        });
        continue;
      }

      const execCanvas = agent.publishedCanvas;
      const validation = validateCanvasGraph(execCanvas);
      if (!validation.valid) {
        await releaseAndAdvanceSchedule({
          scheduleId: sched.id,
          cronExpression: sched.cronExpression,
          timezone: sched.timezone,
          ranAt: now,
        });
        results.push({
          scheduleId: sched.id,
          agentId: sched.agentId,
          status: "skipped_invalid_graph",
        });
        continue;
      }

      const payload = {
        scheduledAt: now.toISOString(),
        cronExpression: sched.cronExpression,
        timezone: sched.timezone,
      };

      const runResult = await runAgentWorkflow({
        agentId: agent.id,
        canvas: execCanvas,
        userId: sched.userId,
        history: [],
        triggerType: "schedule",
        triggerPayload: payload,
      });

      await releaseAndAdvanceSchedule({
        scheduleId: sched.id,
        cronExpression: sched.cronExpression,
        timezone: sched.timezone,
        ranAt: now,
      });

      results.push({
        scheduleId: sched.id,
        agentId: sched.agentId,
        runId: runResult.runId,
        status: "completed",
      });
    } catch {
      await releaseAndAdvanceSchedule({
        scheduleId: sched.id,
        cronExpression: sched.cronExpression,
        timezone: sched.timezone,
        ranAt: now,
      }).catch(() => undefined);

      results.push({
        scheduleId: sched.id,
        agentId: sched.agentId,
        status: "failed",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    checkedAt: now.toISOString(),
    triggered: results.length,
    results,
  });
}

export async function GET(request: Request) {
  return handleCronTick(request);
}

export async function POST(request: Request) {
  return handleCronTick(request);
}
