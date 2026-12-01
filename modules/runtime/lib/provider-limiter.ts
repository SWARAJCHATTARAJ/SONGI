import { getEnv } from "@/lib/env";
import type { LlmProvider } from "@/modules/workflows/lib/schema";
import { classifyLlmError } from "./llm-errors";

type Waiter = {
  resolve: () => void;
  reject: (err: Error) => void;
  cleanup?: () => void;
};

const activeCounts = new Map<LlmProvider, number>();
const waitQueues = new Map<LlmProvider, Waiter[]>();

function getConfiguredConcurrencyLimit(): number {
  try {
    return getEnv().PROVIDER_CONCURRENCY_LIMIT;
  } catch {
    const raw = Number(process.env.PROVIDER_CONCURRENCY_LIMIT);
    return Number.isInteger(raw) && raw >= 1 && raw <= 20 ? raw : 2;
  }
}

export function resetProviderLimiterForTests(): void {
  activeCounts.clear();
  waitQueues.clear();
}

export function getActiveProviderCount(provider: LlmProvider): number {
  return activeCounts.get(provider) ?? 0;
}

async function acquireSlot(
  provider: LlmProvider,
  limit: number,
  signal?: AbortSignal
): Promise<() => void> {
  if (signal?.aborted) {
    throw new Error("Execution aborted.");
  }

  const current = activeCounts.get(provider) ?? 0;
  if (current < limit) {
    activeCounts.set(provider, current + 1);
  } else {
    await new Promise<void>((resolve, reject) => {
      const queue = waitQueues.get(provider) ?? [];
      const waiter: Waiter = {
        resolve: () => {
          waiter.cleanup?.();
          resolve();
        },
        reject: (err) => {
          waiter.cleanup?.();
          reject(err);
        },
      };

      if (signal) {
        const onAbort = () => {
          const q = waitQueues.get(provider);
          if (q) {
            const idx = q.indexOf(waiter);
            if (idx >= 0) q.splice(idx, 1);
          }
          waiter.reject(new Error("Execution aborted."));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        waiter.cleanup = () => signal.removeEventListener("abort", onAbort);
      }

      queue.push(waiter);
      waitQueues.set(provider, queue);
    });
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const queue = waitQueues.get(provider);
    if (queue && queue.length > 0) {
      const next = queue.shift()!;
      next.resolve();
      return;
    }
    const prev = activeCounts.get(provider) ?? 1;
    activeCounts.set(provider, Math.max(0, prev - 1));
  };
}

async function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Execution aborted."));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Execution aborted."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function withProviderExecution<T>(
  provider: LlmProvider,
  fn: () => Promise<T>,
  options?: {
    signal?: AbortSignal;
    concurrencyLimit?: number;
    maxRateLimitRetries?: number;
    baseBackoffMs?: number;
  }
): Promise<T> {
  const limit = options?.concurrencyLimit ?? getConfiguredConcurrencyLimit();
  const maxRetries = options?.maxRateLimitRetries ?? 2;
  const baseBackoffMs = options?.baseBackoffMs ?? 1000;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const release = await acquireSlot(provider, limit, options?.signal);
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const classified = classifyLlmError(error);
      if (classified.code !== "rate_limit" || attempt >= maxRetries) {
        throw error;
      }
      const waitMs = classified.retryAfterSeconds
        ? Math.min(15_000, classified.retryAfterSeconds * 1000)
        : Math.min(15_000, baseBackoffMs * Math.pow(2, attempt));
      release();
      await sleepAbortable(waitMs, options?.signal);
      continue;
    } finally {
      release();
    }
  }

  throw lastError;
}
