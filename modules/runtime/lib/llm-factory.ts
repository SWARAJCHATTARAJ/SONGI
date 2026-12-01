import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import { getEnv } from "@/lib/env";
import type { LlmProvider } from "@/modules/workflows/lib/schema";

export class LlmConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmConfigurationError";
  }
}

export type CreateChatModelOptions = {
  provider?: LlmProvider;
  modelId?: string;
  temperature?: number;
  apiKeyOverride?: string;
};

/**
 * Single LLM provider factory for Songi.
 * Resolves Groq (default), OpenAI, or NVIDIA NIM (via ChatOpenAI baseURL)
 * using optional per-node credential override or validated environment config.
 */
export function createChatModel(
  options: CreateChatModelOptions = {}
): BaseChatModel {
  const env = getEnv();
  const provider: LlmProvider = options.provider ?? env.LLM_PROVIDER;
  const temperature = options.temperature ?? 0.2;

  switch (provider) {
    case "groq": {
      const apiKey = options.apiKeyOverride || env.GROQ_API_KEY;
      if (!apiKey) {
        throw new LlmConfigurationError(
          "GROQ_API_KEY is not configured. Add GROQ_API_KEY to .env, attach a Groq credential, or pick another provider."
        );
      }
      return new ChatGroq({
        apiKey,
        model: options.modelId?.trim() || env.GROQ_MODEL,
        temperature,
        streaming: true,
      });
    }

    case "openai": {
      const apiKey = options.apiKeyOverride || env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new LlmConfigurationError(
          "OPENAI_API_KEY is not configured. Add OPENAI_API_KEY to .env, attach an OpenAI credential, or switch the node to Groq."
        );
      }
      return new ChatOpenAI({
        apiKey,
        model: options.modelId?.trim() || env.OPENAI_MODEL,
        temperature,
        streaming: true,
      });
    }

    case "nvidia": {
      const apiKey = options.apiKeyOverride || env.NVIDIA_API_KEY;
      if (!apiKey) {
        throw new LlmConfigurationError(
          "NVIDIA_API_KEY is not configured. Add NVIDIA_API_KEY to .env, attach an NVIDIA credential, or switch the node to Groq."
        );
      }
      return new ChatOpenAI({
        apiKey,
        model: options.modelId?.trim() || env.NVIDIA_MODEL,
        temperature,
        streaming: true,
        configuration: {
          baseURL: env.NVIDIA_BASE_URL,
        },
      });
    }
  }
}
