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
};

/**
 * Single LLM provider factory for Songi.
 * Resolves Groq (default), OpenAI, or NVIDIA NIM (via ChatOpenAI baseURL)
 * using validated environment configuration.
 */
export function createChatModel(
  options: CreateChatModelOptions = {}
): BaseChatModel {
  const env = getEnv();
  const provider: LlmProvider = options.provider ?? env.LLM_PROVIDER;
  const temperature = options.temperature ?? 0.2;

  switch (provider) {
    case "groq": {
      if (!env.GROQ_API_KEY) {
        throw new LlmConfigurationError(
          "GROQ_API_KEY is not configured. Add GROQ_API_KEY to .env or choose another LLM provider."
        );
      }
      return new ChatGroq({
        apiKey: env.GROQ_API_KEY,
        model: options.modelId?.trim() || env.GROQ_MODEL,
        temperature,
        streaming: true,
      });
    }

    case "openai": {
      if (!env.OPENAI_API_KEY) {
        throw new LlmConfigurationError(
          "OPENAI_API_KEY is not configured. Add OPENAI_API_KEY to .env or switch the node to Groq."
        );
      }
      return new ChatOpenAI({
        apiKey: env.OPENAI_API_KEY,
        model: options.modelId?.trim() || env.OPENAI_MODEL,
        temperature,
        streaming: true,
      });
    }

    case "nvidia": {
      if (!env.NVIDIA_API_KEY) {
        throw new LlmConfigurationError(
          "NVIDIA_API_KEY is not configured. Add NVIDIA_API_KEY to .env or switch the node to Groq."
        );
      }
      return new ChatOpenAI({
        apiKey: env.NVIDIA_API_KEY,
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
