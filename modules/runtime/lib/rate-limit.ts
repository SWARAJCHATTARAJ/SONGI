import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
  retryAfterSeconds: number;
};

export interface RateLimitStore {
  get(key: string): Promise<{ count: number; resetAt: Date } | null>;
  upsert(key: string, count: number, resetAt: Date): Promise<void>;
}

const prismaRateLimitStore: RateLimitStore = {
  async get(key) {
    return prisma.rateLimitBucket.findUnique({
      where: { key },
      select: { count: true, resetAt: true },
    });
  },
  async upsert(key, count, resetAt) {
    await prisma.rateLimitBucket.upsert({
      where: { key },
      create: { key, count, resetAt },
      update: { count, resetAt },
    });
  },
};

export async function consumeRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  now?: Date;
  store?: RateLimitStore;
}): Promise<RateLimitResult> {
  const {
    key,
    limit,
    windowMs,
    now = new Date(),
    store = prismaRateLimitStore,
  } = params;

  const existing = await store.get(key);
  const windowExpired = !existing || existing.resetAt.getTime() <= now.getTime();

  if (windowExpired) {
    const resetAt = new Date(now.getTime() + windowMs);
    await store.upsert(key, 1, resetAt);
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAt,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000)
    );
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds,
    };
  }

  const nextCount = existing.count + 1;
  await store.upsert(key, nextCount, existing.resetAt);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - nextCount),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000)
    ),
  };
}

export async function checkUserRunRateLimit(
  userId: string
): Promise<RateLimitResult> {
  const env = getEnv();
  return consumeRateLimit({
    key: `run:${userId}`,
    limit: env.RUN_RATE_LIMIT_MAX,
    windowMs: env.RUN_RATE_LIMIT_WINDOW_MS,
  });
}
