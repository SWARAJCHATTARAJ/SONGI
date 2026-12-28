import { prisma } from "@/lib/db";

const MAX_RUN_FIELD_CHARS = 20_480; // 20 KB cap per stored input/output field

export function sanitizeAndTrimRunText(raw: unknown): string {
  let str: string;
  if (typeof raw === "string") {
    str = raw;
  } else {
    try {
      str = JSON.stringify(raw ?? "");
    } catch {
      str = String(raw ?? "");
    }
  }

  // Redact obvious credential-like tokens if any leak into payloads/errors
  const redacted = str
    .replace(/Bearer\s+[A-Za-z0-9._\-]{10,}/gi, "Bearer [REDACTED]")
    .replace(/\b(sk-[A-Za-z0-9_\-]{10,}|ghp_[A-Za-z0-9]{10,}|xox[baprs]-[A-Za-z0-9\-]{10,}|nvapi-[A-Za-z0-9_\-]{10,}|gsk_[A-Za-z0-9]{10,})\b/g, "[REDACTED]");

  if (redacted.length <= MAX_RUN_FIELD_CHARS) {
    return redacted;
  }
  return `${redacted.slice(0, MAX_RUN_FIELD_CHARS)}\n\n[Trimmed to 20 KB]`;
}

export type NodeRunInputRecord = {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: "running" | "completed" | "failed";
  input: unknown;
  output: unknown;
  error?: string;
  durationMs: number;
  tokens?: number;
  order: number;
};

export async function createRunRecord(params: {
  agentId: string;
  userId: string;
  triggerType: "chat" | "webhook" | "schedule";
  input: unknown;
}): Promise<string> {
  const row = await prisma.run.create({
    data: {
      agentId: params.agentId,
      userId: params.userId,
      triggerType: params.triggerType,
      status: "running",
      input: sanitizeAndTrimRunText(params.input),
      output: "",
    },
    select: { id: true },
  });
  return row.id;
}

export async function recordNodeRun(params: {
  runId: string;
  entry: NodeRunInputRecord;
}): Promise<void> {
  await prisma.nodeRun.create({
    data: {
      runId: params.runId,
      nodeId: params.entry.nodeId,
      nodeName: params.entry.nodeName,
      nodeType: params.entry.nodeType,
      status: params.entry.status,
      input: sanitizeAndTrimRunText(params.entry.input),
      output: sanitizeAndTrimRunText(params.entry.output),
      error: params.entry.error
        ? sanitizeAndTrimRunText(params.entry.error)
        : null,
      durationMs: Math.max(0, Math.round(params.entry.durationMs)),
      tokens: Math.max(0, Math.round(params.entry.tokens ?? 0)),
      order: params.entry.order,
    },
  });
}

export async function finalizeRunRecord(params: {
  runId: string;
  status: "completed" | "failed" | "waiting_approval" | "cancelled";
  output: unknown;
  error?: string;
  tokens?: number;
}): Promise<void> {
  // A node interrupted by the user did not fail.
  if (params.status === "cancelled") {
    await prisma.nodeRun.updateMany({
      where: { runId: params.runId, status: "failed" },
      data: { status: "cancelled", error: null },
    });
  }

  await prisma.run.update({
    where: { id: params.runId },
    data: {
      status: params.status,
      output: sanitizeAndTrimRunText(params.output),
      error: params.error ? sanitizeAndTrimRunText(params.error) : null,
      tokens: Math.max(0, Math.round(params.tokens ?? 0)),
      finishedAt:
        params.status === "waiting_approval" ? null : new Date(),
    },
  });
}
