import { getEnv } from "@/lib/env";

export type EmbeddingProvider = "nvidia" | "openai";

export type EmbedOptions = {
  inputType?: "passage" | "query";
  providerOverride?: EmbeddingProvider;
  modelOverride?: string;
  signal?: AbortSignal;
};

type EmbeddingApiResponse = {
  data?: Array<{ embedding?: unknown; index?: number }>;
  error?: { message?: string };
};

export function resolveEmbeddingConfig(options?: EmbedOptions): {
  provider: EmbeddingProvider;
  model: string;
  url: string;
  apiKey: string;
  dimensions: number;
} {
  const env = getEnv();
  const provider: EmbeddingProvider =
    options?.providerOverride ??
    env.EMBEDDING_PROVIDER ??
    (env.NVIDIA_API_KEY ? "nvidia" : "openai");

  const dimensions = env.EMBEDDING_DIMENSIONS;

  if (provider === "nvidia") {
    const apiKey = env.NVIDIA_API_KEY;
    if (!apiKey) {
      throw new Error("NVIDIA_API_KEY is missing for NVIDIA embeddings.");
    }
    const base = env.NVIDIA_BASE_URL.replace(/\/$/, "");
    return {
      provider,
      model: options?.modelOverride ?? env.EMBEDDING_MODEL ?? "nvidia/nv-embedqa-e5-v5",
      url: `${base}/embeddings`,
      apiKey,
      dimensions,
    };
  }

  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing for OpenAI embeddings.");
  }

  return {
    provider,
    model: options?.modelOverride ?? env.EMBEDDING_MODEL ?? "text-embedding-3-small",
    url: "https://api.openai.com/v1/embeddings",
    apiKey,
    dimensions,
  };
}

export async function embedTexts(
  texts: string[],
  options?: EmbedOptions
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const cfg = resolveEmbeddingConfig(options);

  const vectors: number[][] = [];
  const batchSize = 32;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const bodyPayload: Record<string, unknown> = {
      model: cfg.model,
      input: batch,
      encoding_format: "float",
    };

    if (cfg.provider === "nvidia") {
      bodyPayload.input_type = options?.inputType ?? "passage";
      bodyPayload.truncate = "END";
    } else {
      bodyPayload.dimensions = cfg.dimensions;
    }

    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
      signal: options?.signal ?? AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Embeddings API (${cfg.provider}) failed (${res.status}): ${errText.slice(0, 200)}`
      );
    }

    const json = (await res.json()) as EmbeddingApiResponse;
    if (!Array.isArray(json.data)) {
      throw new Error("Embeddings API returned invalid payload.");
    }

    const sorted = [...json.data].sort(
      (a, b) => (a.index ?? 0) - (b.index ?? 0)
    );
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
