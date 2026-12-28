"use server";

import { prisma } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";

export type WorkspaceStats = {
  runs: number;
  successRate: number | null;
  tokens: number;
};

export async function getWorkspaceStatsAction(): Promise<WorkspaceStats | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const groups = await prisma.run.groupBy({
    by: ["status"],
    where: { userId, startedAt: { gte: since } },
    _count: { _all: true },
    _sum: { tokens: true },
  });

  const count = (status: string) =>
    groups.find((g) => g.status === status)?._count._all ?? 0;
  const finished = count("completed") + count("failed");

  return {
    runs: groups.reduce((sum, g) => sum + g._count._all, 0),
    successRate: finished
      ? Math.round((count("completed") / finished) * 100)
      : null,
    tokens: groups.reduce((sum, g) => sum + (g._sum.tokens ?? 0), 0),
  };
}
