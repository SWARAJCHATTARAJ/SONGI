import type { LlmProvider } from "@/modules/workflows/lib/schema";

export type ModelOption = {
  provider: LlmProvider;
  modelId: string;
  label: string;
};

export const MODEL_CATALOG: ModelOption[] = [
  {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    label: "Llama 3.3 70B (Groq)",
  },
  {
    provider: "groq",
    modelId: "llama-3.1-8b-instant",
    label: "Llama 3.1 8B Instant (Groq)",
  },
  {
    provider: "groq",
    modelId: "qwen/qwen3-32b",
    label: "Qwen 3 32B (Groq)",
  },
  {
    provider: "openai",
    modelId: "gpt-4o-mini",
    label: "GPT-4o Mini (OpenAI)",
  },
  {
    provider: "openai",
    modelId: "gpt-4o",
    label: "GPT-4o (OpenAI)",
  },
  {
    provider: "nvidia",
    modelId: "meta/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B (NVIDIA NIM)",
  },
  {
    provider: "nvidia",
    modelId: "deepseek-ai/deepseek-v3.1",
    label: "DeepSeek V3.1 (NVIDIA NIM)",
  },
];

export const PROVIDER_LABELS: Record<LlmProvider, string> = {
  groq: "Groq",
  openai: "OpenAI",
  nvidia: "NVIDIA NIM",
};

export function getDefaultModelForProvider(provider: LlmProvider): string {
  const match = MODEL_CATALOG.find((m) => m.provider === provider);
  return match?.modelId ?? "llama-3.3-70b-versatile";
}

export function getModelsForProvider(provider: LlmProvider): ModelOption[] {
  return MODEL_CATALOG.filter((m) => m.provider === provider);
}
