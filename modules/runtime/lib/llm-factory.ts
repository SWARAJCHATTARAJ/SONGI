import "server-only";

import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatGroq } from "@langchain/groq";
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
 * Single model factory for Songi. Uses the per-node credential when one is
 * attached, otherwise the validated environment config.
 */
export function createChatModel(
  options: CreateChatModelOptions = {}
): BaseChatModel {
  const env = getEnv();
  const temperature = options.temperature ?? 0.2;
  const explicitModel =
    options.modelId?.trim() && options.modelId.trim() !== "default"
      ? options.modelId.trim()
      : undefined;

  const apiKey = options.apiKeyOverride || env.GROQ_API_KEY;
  if (!apiKey) {
    throw new LlmConfigurationError(
      "GROQ_API_KEY is not configured. Add GROQ_API_KEY to the environment or attach a Groq credential."
    );
  }
  return new ChatGroq({
    apiKey,
    model: explicitModel || env.GROQ_DEFAULT_MODEL || "openai/gpt-oss-120b",
    temperature,
    streaming: true,
  });
}
