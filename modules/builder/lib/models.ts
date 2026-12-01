import type { LlmProvider } from "@/modules/workflows/lib/schema";

export type ModelOption = {
  provider: LlmProvider;
  modelId: string;
  label: string;
  supportsTools: boolean;
};

export const MODEL_CATALOG: ModelOption[] = [
  {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    label: "Llama 3.3 70B (Groq)",
    supportsTools: true,
  },
  {
    provider: "groq",
    modelId: "qwen/qwen3-32b",
    label: "Qwen 3 32B (Groq)",
    supportsTools: true,
  },
  {
    provider: "groq",
    modelId: "meta-llama/llama-4-scout-17b-16e-instruct",
    label: "Llama 4 Scout 17B (Groq)",
    supportsTools: true,
  },
  {
    provider: "groq",
    modelId: "llama-3.1-8b-instant",
    label: "Llama 3.1 8B Instant (Groq)",
    supportsTools: true,
  },
  {
    provider: "groq",
    modelId: "gemma2-9b-it",
    label: "Gemma 2 9B (Groq — chat only)",
    supportsTools: false,
  },
  {
    provider: "nvidia",
    modelId: "meta/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B (NVIDIA NIM)",
    supportsTools: true,
  },
  {
    provider: "nvidia",
    modelId: "deepseek-ai/deepseek-v3.1",
    label: "DeepSeek V3.1 (NVIDIA NIM)",
    supportsTools: true,
  },
  {
    provider: "nvidia",
    modelId: "qwen/qwen2.5-72b-instruct",
    label: "Qwen 2.5 72B (NVIDIA NIM)",
    supportsTools: true,
  },
  {
    provider: "nvidia",
    modelId: "mistralai/mistral-large-2-instruct",
    label: "Mistral Large 2 (NVIDIA NIM)",
    supportsTools: true,
  },
  {
    provider: "nvidia",
    modelId: "deepseek-ai/deepseek-r1",
    label: "DeepSeek R1 (NVIDIA NIM — reasoning only)",
    supportsTools: false,
  },
  {
    provider: "nvidia",
    modelId: "google/gemma-2-27b-it",
    label: "Gemma 2 27B (NVIDIA NIM — chat only)",
    supportsTools: false,
  },
  {
    provider: "openai",
    modelId: "gpt-4o-mini",
    label: "GPT-4o Mini (OpenAI)",
    supportsTools: true,
  },
  {
    provider: "openai",
    modelId: "gpt-4o",
    label: "GPT-4o (OpenAI)",
    supportsTools: true,
  },
];

export const PROVIDER_LABELS: Record<LlmProvider, string> = {
  groq: "Groq",
  nvidia: "NVIDIA NIM",
  openai: "OpenAI",
};

export function getDefaultModelForProvider(provider: LlmProvider): string {
  const match = MODEL_CATALOG.find((m) => m.provider === provider);
  return match?.modelId ?? "llama-3.3-70b-versatile";
}

export function getModelsForProvider(provider: LlmProvider): ModelOption[] {
  return MODEL_CATALOG.filter((m) => m.provider === provider);
}

export function getModelOption(
  provider: LlmProvider,
  modelId: string
): ModelOption | undefined {
  return MODEL_CATALOG.find(
    (m) => m.provider === provider && m.modelId === modelId
  );
}

export function modelSupportsTools(
  provider: LlmProvider,
  modelId: string
): boolean {
  const found = getModelOption(provider, modelId);
  return found ? found.supportsTools : true;
}
