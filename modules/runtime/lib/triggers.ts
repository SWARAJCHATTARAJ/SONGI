import "server-only";

import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import {
  computeNextRunAt,
  isValidCronAndTimezone,
} from "@/modules/workflows/lib/cron";
import type { CanvasState } from "@/modules/workflows/lib/schema";

export { computeNextRunAt, isValidCronAndTimezone };

export function generateWebhookSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashWebhookSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret, "utf8").digest("hex");
}

export function verifyWebhookSecret(
  providedSecret: string,
  storedHash: string
): boolean {
  if (!providedSecret || !storedHash) return false;
  const computed = hashWebhookSecret(providedSecret);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyCronSecret(
  request: Request,
  expectedSecret: string | undefined
): boolean {
  if (!expectedSecret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const customHeader = request.headers.get("x-cron-secret")?.trim() ?? "";
  const provided = bearer || customHeader;
  if (!provided) return false;

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function syncAgentScheduleFromCanvas(params: {
  agentId: string;
  userId: string;
  canvas: CanvasState;
}): Promise<void> {
  const triggerNode = params.canvas.nodes.find((n) => n.type === "trigger");

  if (!triggerNode || triggerNode.data.triggerType !== "schedule") {
    await prisma.agentSchedule.deleteMany({
      where: { agentId: params.agentId, userId: params.userId },
    });
    return;
  }

  const { cronExpression, timezone, enabled } = triggerNode.data;
  const nextRunAt = enabled
    ? computeNextRunAt(cronExpression, timezone)
    : null;

  await prisma.agentSchedule.upsert({
    where: { agentId: params.agentId },
    create: {
      agentId: params.agentId,
      userId: params.userId,
      cronExpression,
      timezone,
      enabled,
      nextRunAt,
    },
    update: {
      cronExpression,
      timezone,
      enabled,
      nextRunAt,
      lockedAt: null,
    },
  });
}

export type ClaimedSchedule = {
  id: string;
  agentId: string;
  userId: string;
  cronExpression: string;
  timezone: string;
};

export async function claimDueSchedules(
  now = new Date(),
  limit = 20
): Promise<ClaimedSchedule[]> {
  const staleLockCutoff = new Date(now.getTime() - 5 * 60_000);
  const candidates = await prisma.agentSchedule.findMany({
    where: {
      enabled: true,
      nextRunAt: { lte: now },
      OR: [{ lockedAt: null }, { lockedAt: { lt: staleLockCutoff } }],
    },
    orderBy: { nextRunAt: "asc" },
    take: limit,
    select: {
      id: true,
      agentId: true,
      userId: true,
      cronExpression: true,
      timezone: true,
    },
  });

  const claimed: ClaimedSchedule[] = [];
  for (const cand of candidates) {
    const res = await prisma.agentSchedule.updateMany({
      where: {
        id: cand.id,
        enabled: true,
        nextRunAt: { lte: now },
        OR: [{ lockedAt: null }, { lockedAt: { lt: staleLockCutoff } }],
      },
      data: { lockedAt: now },
    });
    if (res.count === 1) {
      claimed.push(cand);
    }
  }
  return claimed;
}

export async function releaseAndAdvanceSchedule(params: {
  scheduleId: string;
  cronExpression: string;
  timezone: string;
  ranAt: Date;
}): Promise<void> {
  const nextRunAt = computeNextRunAt(
    params.cronExpression,
    params.timezone,
    params.ranAt
  );
  await prisma.agentSchedule.update({
    where: { id: params.scheduleId },
    data: {
      lastRunAt: params.ranAt,
      nextRunAt,
      lockedAt: null,
    },
  });
}
