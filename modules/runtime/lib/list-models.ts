import "server-only";

import { createHash } from "node:crypto";
import { getEnv } from "@/lib/env";
import type { LlmProvider } from "@/modules/workflows/lib/schema";

export type ListedModel = {
  id: string;
  label: string;
  provider: LlmProvider;
  verified: boolean;
  contextWindow?: number;
  ownedBy?: string;
};

export type ListModelsResult = {
  provider: LlmProvider;
  models: ListedModel[];
  source: "api" | "fallback";
  defaultModelId: string | null;
  error?: string;
};

export const STATIC_FALLBACK_MODELS: Record<LlmProvider, ListedModel[]> = {
  groq: [
    {
      id: "openai/gpt-oss-120b",
      label: "openai/gpt-oss-120b (not verified)",
      provider: "groq",
      verified: false,
    },
    {
      id: "openai/gpt-oss-20b",
      label: "openai/gpt-oss-20b (not verified)",
      provider: "groq",
      verified: false,
    },
  ],
  nvidia: [
    {
      id: "moonshotai/kimi-k3.1-pro",
      label: "moonshotai/kimi-k3.1-pro (not verified)",
      provider: "nvidia",
      verified: false,
    },
  ],
};

const KNOWN_LEGACY_UNAVAILABLE_MODELS = new Set([
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
  "llama3-70b-8192",
  "llama3-8b-8192",
  "mixtral-8x7b-32768",
  "gemma2-9b-it",
  "gemma-7b-it",
  "gpt-4o",
  "gpt-4o-mini",
  "gpt-4-turbo",
  "gpt-3.5-turbo",
  "meta/llama-3.3-70b-instruct",
]);

export function isKnownLegacyUnavailableModel(modelId: string): boolean {
  const normalized = modelId.trim().toLowerCase();
  return KNOWN_LEGACY_UNAVAILABLE_MODELS.has(normalized);
}

type RawProviderModel = {
  id?: unknown;
  object?: unknown;
  active?: unknown;
  owned_by?: unknown;
  context_window?: unknown;
  type?: unknown;
  mode?: unknown;
  modality?: unknown;
  input_modalities?: unknown;
  output_modalities?: unknown;
  capabilities?: unknown;
};

const NON_CHAT_ID_PATTERN =
  /(whisper|(^|[-_/])tts([-_/]|$)|orpheus|embed|rerank|guard|shieldgemma|vision[-_]?only|paligemma|kosmos|florence|deplot|neva|vila|fuyu|ocr)/i;

const NON_CHAT_TYPE_PATTERN =
  /(whisper|tts|audio|speech|embed|embedding|rerank|guard|moderation|image|vision[-_]?only|ocr)/i;

export function isChatModelCandidate(raw: RawProviderModel): boolean {
  if (typeof raw.id !== "string" || raw.id.trim().length === 0) {
    return false;
  }
  const id = raw.id.trim();

  if (raw.active === false) {
    return false;
  }

  if (NON_CHAT_ID_PATTERN.test(id)) {
    return false;
  }

  for (const metaField of [raw.type, raw.mode, raw.modality, raw.object]) {
    if (
      typeof metaField === "string" &&
      metaField !== "model" &&
      NON_CHAT_TYPE_PATTERN.test(metaField)
    ) {
      return false;
    }
  }

  if (Array.isArray(raw.output_modalities)) {
    const outputs = raw.output_modalities.map((v) => String(v).toLowerCase());
    if (outputs.length > 0 && !outputs.includes("text")) {
      return false;
    }
  }

  if (Array.isArray(raw.input_modalities)) {
    const inputs = raw.input_modalities.map((v) => String(v).toLowerCase());
    if (
      inputs.length > 0 &&
      !inputs.includes("text") &&
      inputs.some((i) => i.includes("image") || i.includes("audio"))
    ) {
      return false;
    }
  }

  if (raw.capabilities && typeof raw.capabilities === "object") {
    const caps = raw.capabilities as Record<string, unknown>;
    if (caps.chat === false || caps.text === false) {
      return false;
    }
    if (caps.embeddings === true && caps.chat !== true) {
      return false;
    }
  }

  return true;
}

const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;

type CacheEntry = {
  models: ListedModel[];
  expiresAt: number;
};

const modelsCache = new Map<string, CacheEntry>();

export function clearModelsCache(): void {
  modelsCache.clear();
}

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

function readProviderEnv() {
  try {
    const env = getEnv();
    return {
      groqApiKey: env.GROQ_API_KEY,
      groqDefaultModel: env.GROQ_DEFAULT_MODEL,
      nvidiaApiKey: env.NVIDIA_API_KEY,
      nvidiaBaseUrl: env.NVIDIA_BASE_URL,
      nvidiaDefaultModel: env.NVIDIA_DEFAULT_MODEL,
    };
  } catch {
    return {
      groqApiKey: process.env.GROQ_API_KEY?.trim() || undefined,
      groqDefaultModel: process.env.GROQ_DEFAULT_MODEL?.trim() || undefined,
      nvidiaApiKey: process.env.NVIDIA_API_KEY?.trim() || undefined,
      nvidiaBaseUrl:
        process.env.NVIDIA_BASE_URL?.trim() ||
        "https://integrate.api.nvidia.com/v1",
      nvidiaDefaultModel: process.env.NVIDIA_DEFAULT_MODEL?.trim() || undefined,
    };
  }
}

function buildFallbackModels(provider: LlmProvider): ListedModel[] {
  return STATIC_FALLBACK_MODELS[provider].map((m) => ({ ...m }));
}

// Providers list models in no fixed order, and some of them cannot call tools,
// so automatic choices go by preference rather than by position.
const PREFERRED_DEFAULT_MODELS = [
  "openai/gpt-oss-120b",
  "moonshotai/kimi-k3.1-pro",
  "openai/gpt-oss-20b",
];
const PREFERRED_SMALL_MODELS = ["openai/gpt-oss-20b"];
const NO_TOOL_CALLING_PATTERN = /(^|\/)(allam|groq\/compound|compound)/i;

function firstListed(models: ListedModel[], ids: string[]): string | undefined {
  return ids.find((id) => models.some((m) => m.id === id));
}

export function pickDefaultModel(models: ListedModel[]): string | null {
  return (
    firstListed(models, PREFERRED_DEFAULT_MODELS) ??
    models.find((m) => !NO_TOOL_CALLING_PATTERN.test(m.id))?.id ??
    models[0]?.id ??
    null
  );
}

export function pickSmallModel(models: ListedModel[]): string | null {
  if (models.length <= 1) return null;
  const preferred = firstListed(models, PREFERRED_SMALL_MODELS);
  if (preferred) return preferred;
  const smallMatch = models.find((m) =>
    !NO_TOOL_CALLING_PATTERN.test(m.id) &&
    /(^|[-_/])(20b|8b|7b|9b|3b|mini|small|instant|flash|lite|nano)([-_/]|$)/i.test(
      m.id
    )
  );
  if (smallMatch) return smallMatch.id;
  return null;
}

export async function listProviderModels(params: {
  provider: LlmProvider;
  apiKeyOverride?: string;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<ListModelsResult> {
  const env = readProviderEnv();
  const provider = params.provider;
  const apiKey =
    params.apiKeyOverride?.trim() ||
    (provider === "groq" ? env.groqApiKey : env.nvidiaApiKey);

  const envDefault =
    provider === "groq" ? env.groqDefaultModel : env.nvidiaDefaultModel;

  if (!apiKey) {
    const fallback = buildFallbackModels(provider);
    return {
      provider,
      models: fallback,
      source: "fallback",
      defaultModelId: envDefault ?? fallback[0]?.id ?? null,
    };
  }

  const baseUrl =
    provider === "groq"
      ? "https://api.groq.com/openai/v1"
      : env.nvidiaBaseUrl.replace(/\/+$/, "");

  const cacheKey = `${provider}:${baseUrl}:${hashKey(apiKey)}`;
  const now = Date.now();
  if (!params.forceRefresh) {
    const cached = modelsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return {
        provider,
        models: cached.models,
        source: "api",
        defaultModelId: envDefault ?? pickDefaultModel(cached.models),
      };
    }
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const endpoint = `${baseUrl}/models`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetchFn(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        const fallback = buildFallbackModels(provider);
        return {
          provider,
          models: fallback,
          source: "fallback",
          defaultModelId: envDefault ?? fallback[0]?.id ?? null,
          error: `Provider returned HTTP ${response.status}${text ? `: ${text.slice(0, 160)}` : ""}`,
        };
      }

      const json = (await response.json()) as { data?: RawProviderModel[] };
      const rawList = Array.isArray(json?.data) ? json.data : [];

      const seen = new Set<string>();
      const models: ListedModel[] = [];

      for (const raw of rawList) {
        if (!isChatModelCandidate(raw)) continue;
        const id = String(raw.id).trim();
        if (seen.has(id)) continue;
        seen.add(id);
        models.push({
          id,
          label: id,
          provider,
          verified: true,
          contextWindow:
            typeof raw.context_window === "number"
              ? raw.context_window
              : undefined,
          ownedBy:
            typeof raw.owned_by === "string" ? raw.owned_by : undefined,
        });
      }

      if (models.length === 0) {
        const fallback = buildFallbackModels(provider);
        return {
          provider,
          models: fallback,
          source: "fallback",
          defaultModelId: envDefault ?? fallback[0]?.id ?? null,
          error: "Provider returned no usable chat models.",
        };
      }

      modelsCache.set(cacheKey, {
        models,
        expiresAt: now + MODELS_CACHE_TTL_MS,
      });

      return {
        provider,
        models,
        source: "api",
        defaultModelId: envDefault ?? pickDefaultModel(models),
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const fallback = buildFallbackModels(provider);
    return {
      provider,
      models: fallback,
      source: "fallback",
      defaultModelId: envDefault ?? fallback[0]?.id ?? null,
      error:
        err instanceof Error ? err.message : "Could not fetch model list.",
    };
  }
}

export async function resolveRuntimeModel(params: {
  provider: LlmProvider;
  modelId?: string;
  apiKeyOverride?: string;
  preferSmallModel?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<{
  modelId: string;
  fallbackFrom?: string;
  source: "api" | "fallback";
}> {
  const listed = await listProviderModels({
    provider: params.provider,
    apiKeyOverride: params.apiKeyOverride,
    fetchImpl: params.fetchImpl,
  });

  const defaultModel =
    listed.defaultModelId ??
    listed.models[0]?.id ??
    (params.provider === "groq"
      ? "openai/gpt-oss-120b"
      : "moonshotai/kimi-k3.1-pro");

  const requested = params.modelId?.trim();
  if (!requested || requested === "default") {
    if (params.preferSmallModel) {
      const small = pickSmallModel(listed.models);
      if (small) {
        return { modelId: small, source: listed.source };
      }
    }
    return { modelId: defaultModel, source: listed.source };
  }

  if (listed.source === "api") {
    const isAvailable = listed.models.some((m) => m.id === requested);
    if (!isAvailable) {
      return {
        modelId: defaultModel,
        fallbackFrom: requested,
        source: listed.source,
      };
    }
    return { modelId: requested, source: listed.source };
  }

  // In fallback mode, migrate known legacy unavailable models to the default
  if (isKnownLegacyUnavailableModel(requested)) {
    return {
      modelId: defaultModel,
      fallbackFrom: requested,
      source: listed.source,
    };
  }

  return { modelId: requested, source: listed.source };
}
