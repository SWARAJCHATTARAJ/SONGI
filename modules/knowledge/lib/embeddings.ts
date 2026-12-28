import "server-only";

import { getEnv } from "@/lib/env";

export const KNOWLEDGE_COLUMN_DIMENSIONS = 1024;

export class EmbeddingsConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingsConfigurationError";
  }
}

export type EmbeddingsConfigStatus = {
  configured: boolean;
  missing: Array<"NVIDIA_API_KEY" | "EMBEDDINGS_MODEL">;
  model: string | null;
  dimensions: number;
  columnDimensions: number;
  dimensionMismatch: boolean;
};

export type EmbedOptions = {
  inputType?: "passage" | "query";
  modelOverride?: string;
  signal?: AbortSignal;
  batchSize?: number;
  timeoutMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  fetchImpl?: typeof fetch;
};

type EmbeddingApiResponse = {
  data?: Array<{ embedding?: unknown; index?: number }>;
  error?: { message?: string };
};

function readEmbeddingEnv() {
  try {
    const env = getEnv();
    return {
      apiKey: env.NVIDIA_API_KEY,
      baseUrl: env.NVIDIA_BASE_URL,
      model: env.EMBEDDINGS_MODEL,
      dimensions: env.EMBEDDINGS_DIMENSIONS,
    };
  } catch {
    const rawDim = Number(process.env.EMBEDDINGS_DIMENSIONS);
    return {
      apiKey: process.env.NVIDIA_API_KEY?.trim() || undefined,
      baseUrl:
        process.env.NVIDIA_BASE_URL?.trim() ||
        "https://integrate.api.nvidia.com/v1",
      model: process.env.EMBEDDINGS_MODEL?.trim() || undefined,
      dimensions:
        Number.isInteger(rawDim) && rawDim >= 128 && rawDim <= 3072
          ? rawDim
          : KNOWLEDGE_COLUMN_DIMENSIONS,
    };
  }
}

export function getEmbeddingsConfigStatus(): EmbeddingsConfigStatus {
  const env = readEmbeddingEnv();
  const missing: Array<"NVIDIA_API_KEY" | "EMBEDDINGS_MODEL"> = [];
  if (!env.apiKey) missing.push("NVIDIA_API_KEY");
  if (!env.model) missing.push("EMBEDDINGS_MODEL");

  const dimensionMismatch = env.dimensions !== KNOWLEDGE_COLUMN_DIMENSIONS;

  return {
    configured: missing.length === 0 && !dimensionMismatch,
    missing,
    model: env.model ?? null,
    dimensions: env.dimensions,
    columnDimensions: KNOWLEDGE_COLUMN_DIMENSIONS,
    dimensionMismatch,
  };
}

export function resolveEmbeddingConfig(options?: EmbedOptions): {
  provider: "nvidia";
  model: string;
  url: string;
  apiKey: string;
  dimensions: number;
} {
  const env = readEmbeddingEnv();
  if (!env.apiKey) {
    throw new EmbeddingsConfigurationError(
      "NVIDIA_API_KEY is missing. Add NVIDIA_API_KEY to .env to enable Knowledge embeddings."
    );
  }

  const model = options?.modelOverride?.trim() || env.model;
  if (!model) {
    throw new EmbeddingsConfigurationError(
      "EMBEDDINGS_MODEL is not configured. Set EMBEDDINGS_MODEL (and EMBEDDINGS_DIMENSIONS=1024) in .env to enable Knowledge uploads and search."
    );
  }

  if (env.dimensions !== KNOWLEDGE_COLUMN_DIMENSIONS) {
    throw new EmbeddingsConfigurationError(
      `EMBEDDINGS_DIMENSIONS (${env.dimensions}) does not match the database vector(${KNOWLEDGE_COLUMN_DIMENSIONS}) column. Approve a schema migration before changing dimensions.`
    );
  }

  const base = env.baseUrl.replace(/\/+$/, "");
  return {
    provider: "nvidia",
    model,
    url: `${base}/embeddings`,
    apiKey: env.apiKey,
    dimensions: env.dimensions,
  };
}

async function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Embedding request aborted."));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Embedding request aborted."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

function parseRetryAfterMs(response: Response): number | null {
  const header = response.headers.get("retry-after");
  if (!header) return null;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs > 0) {
    return Math.min(15_000, Math.ceil(secs * 1000));
  }
  return null;
}

async function fetchEmbeddingBatchWithRetry(params: {
  url: string;
  apiKey: string;
  bodyPayload: Record<string, unknown>;
  timeoutMs: number;
  maxRetries: number;
  baseBackoffMs: number;
  signal?: AbortSignal;
  fetchImpl: typeof fetch;
}): Promise<EmbeddingApiResponse> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= params.maxRetries; attempt++) {
    if (params.signal?.aborted) {
      throw new Error("Embedding request aborted.");
    }

    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    params.signal?.addEventListener("abort", onParentAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const res = await params.fetchImpl(params.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(params.bodyPayload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        const error = new Error(
          `Embeddings API (nvidia) failed (${res.status}): ${errText.slice(0, 200)}`
        );
        if (isRetryableStatus(res.status) && attempt < params.maxRetries) {
          lastError = error;
          const waitMs =
            parseRetryAfterMs(res) ??
            Math.min(15_000, params.baseBackoffMs * Math.pow(2, attempt));
          clearTimeout(timer);
          params.signal?.removeEventListener("abort", onParentAbort);
          await sleepAbortable(waitMs, params.signal);
          continue;
        }
        throw error;
      }

      return (await res.json()) as EmbeddingApiResponse;
    } catch (error) {
      lastError = error;
      const isUserAbort = params.signal?.aborted;
      const isTimeoutOrNetwork =
        !isUserAbort &&
        error instanceof Error &&
        (error.name === "AbortError" ||
          error.name === "TimeoutError" ||
          error.name === "TypeError" ||
          /timed out|network|fetch/i.test(error.message));

      if (isTimeoutOrNetwork && attempt < params.maxRetries) {
        const waitMs = Math.min(
          15_000,
          params.baseBackoffMs * Math.pow(2, attempt)
        );
        clearTimeout(timer);
        params.signal?.removeEventListener("abort", onParentAbort);
        await sleepAbortable(waitMs, params.signal);
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timer);
      params.signal?.removeEventListener("abort", onParentAbort);
    }
  }

  throw lastError;
}

export async function embedTexts(
  texts: string[],
  options?: EmbedOptions
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const cfg = resolveEmbeddingConfig(options);

  const vectors: number[][] = [];
  const batchSize = Math.max(1, Math.min(128, options?.batchSize ?? 32));
  const timeoutMs = options?.timeoutMs ?? 30_000;
  const maxRetries = options?.maxRetries ?? 2;
  const baseBackoffMs = options?.baseBackoffMs ?? 500;
  const fetchImpl = options?.fetchImpl ?? fetch;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const bodyPayload: Record<string, unknown> = {
      model: cfg.model,
      input: batch,
      encoding_format: "float",
      input_type: options?.inputType ?? "passage",
      truncate: "END",
    };

    const json = await fetchEmbeddingBatchWithRetry({
      url: cfg.url,
      apiKey: cfg.apiKey,
      bodyPayload,
      timeoutMs,
      maxRetries,
      baseBackoffMs,
      signal: options?.signal,
      fetchImpl,
    });

    if (!Array.isArray(json.data)) {
      throw new Error("Embeddings API returned invalid payload.");
    }

    const sorted = [...json.data].sort(
      (a, b) => (a.index ?? 0) - (b.index ?? 0)
    );
    if (sorted.length !== batch.length) {
      throw new Error(
        `Embeddings API returned ${sorted.length} vectors for ${batch.length} inputs.`
      );
    }

    for (const item of sorted) {
      if (!Array.isArray(item.embedding)) {
        throw new Error("Embeddings API omitted embedding vector.");
      }
      const vec = item.embedding.map((n) => {
        const num = Number(n);
        if (!Number.isFinite(num)) {
          throw new Error("Non-finite number in embedding vector.");
        }
        return num;
      });
      if (vec.length !== cfg.dimensions) {
        throw new Error(
          `Expected ${cfg.dimensions}-dim vector from ${cfg.model}, got ${vec.length}.`
        );
      }
      vectors.push(vec);
    }
  }

  return vectors;
}
