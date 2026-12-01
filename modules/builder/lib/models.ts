import type { LlmProvider } from "@/modules/workflows/lib/schema";

export type ModelOption = {
  provider: LlmProvider;
  id: string;
  label: string;
  verified: boolean;
};

export const PROVIDER_LABELS: Record<LlmProvider, string> = {
  groq: "Groq",
  nvidia: "NVIDIA NIM",
};

export const STATIC_FALLBACK_MODEL_OPTIONS: ModelOption[] = [
  {
    provider: "groq",
    id: "openai/gpt-oss-120b",
    label: "openai/gpt-oss-120b (not verified)",
    verified: false,
  },
  {
    provider: "groq",
    id: "openai/gpt-oss-20b",
    label: "openai/gpt-oss-20b (not verified)",
    verified: false,
  },
  {
    provider: "nvidia",
    id: "moonshotai/kimi-k3.1-pro",
    label: "moonshotai/kimi-k3.1-pro (not verified)",
    verified: false,
  },
];

const KNOWN_LEGACY_MODELS = new Set([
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

export function getDefaultModelForProvider(_provider: LlmProvider): string {
  void _provider;
  return "default";
}

export function getFallbackModelsForProvider(
  provider: LlmProvider
): ModelOption[] {
  return STATIC_FALLBACK_MODEL_OPTIONS.filter((m) => m.provider === provider);
}

export function isLegacyUnavailableModelId(modelId: string): boolean {
  const trimmed = modelId.trim().toLowerCase();
  return Boolean(trimmed) && trimmed !== "default" && KNOWN_LEGACY_MODELS.has(trimmed);
}

export function modelToolTestKey(provider: LlmProvider, modelId: string): string {
  return `${provider}:${modelId.trim() || "default"}`;
}
