"use server";

import { HumanMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { fail, type ActionResult } from "@/lib/action-result";
import { withUser } from "@/lib/session";
import { resolveLlmApiKeyFromCredential } from "@/modules/credentials/lib/resolve";
import {
  listProviderModels,
  resolveRuntimeModel,
  type ListModelsResult,
} from "@/modules/runtime/lib/list-models";
import { classifyLlmError } from "@/modules/runtime/lib/llm-errors";
import { createChatModel } from "@/modules/runtime/lib/llm-factory";
import { consumeRateLimit } from "@/modules/runtime/lib/rate-limit";
import { withProviderExecution } from "@/modules/runtime/lib/provider-limiter";
import { extractTextContent } from "@/modules/runtime/lib/run-agent-node";
import { llmProviderSchema } from "@/modules/workflows/lib/schema";

const MODEL_TESTS_PER_HOUR = 30;

const listModelsInputSchema = z.object({
  provider: llmProviderSchema,
  credentialId: z.string().trim().min(1).optional(),
  forceRefresh: z.boolean().optional(),
});

const testModelInputSchema = z.object({
  provider: llmProviderSchema,
  modelId: z.string().trim().min(1),
  credentialId: z.string().trim().min(1).optional(),
  mode: z.enum(["chat", "tools"]),
});

export type ModelTestResultDto = {
  ok: boolean;
  modelId: string;
  latencyMs: number;
  message: string;
  providerError?: string;
};

export type ToolAvailabilityMap = {
  aria_research: boolean;
  prosno_code_search: boolean;
};

export async function getToolAvailabilityAction(): Promise<
  ActionResult<ToolAvailabilityMap>
> {
  return withUser("Failed to check tool availability.", async () => {
    const env = getEnv();
    return {
      ok: true,
      data: {
        aria_research: Boolean(env.ARIA_API_URL && env.ARIA_API_KEY),
        prosno_code_search: Boolean(env.PROSNO_API_URL && env.PROSNO_API_KEY),
      },
    };
  });
}

export async function listModelsAction(
  rawInput: unknown
): Promise<ActionResult<ListModelsResult>> {
  return withUser("Failed to list models.", async (userId) => {
    const parsed = listModelsInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid model query");
    }

    const apiKeyOverride = parsed.data.credentialId
      ? await resolveLlmApiKeyFromCredential({
          credentialId: parsed.data.credentialId,
          userId,
        })
      : undefined;

    const result = await listProviderModels({
      provider: parsed.data.provider,
      apiKeyOverride,
      forceRefresh: parsed.data.forceRefresh,
    });

    return { ok: true, data: result };
  });
}

export async function testNodeModelAction(
  rawInput: unknown
): Promise<ActionResult<ModelTestResultDto>> {
  const startedAt = Date.now();
  return withUser<ModelTestResultDto>("Failed to run model test.", async (userId) => {
    const parsed = testModelInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid test parameters");
    }

    const { provider, modelId, credentialId, mode } = parsed.data;

    // Tests spend provider quota, so they are capped like other LLM calls.
    const rate = await consumeRateLimit({
      key: `model-test:${userId}`,
      limit: MODEL_TESTS_PER_HOUR,
      windowMs: 60 * 60 * 1000,
    });
    if (!rate.allowed) {
      return fail("RATE_LIMITED", "Model test limit reached. Try again later.");
    }
    const apiKeyOverride = credentialId
      ? await resolveLlmApiKeyFromCredential({ credentialId, userId })
      : undefined;

    let targetModelId = modelId;
    if (modelId === "default") {
      const resolved = await resolveRuntimeModel({
        provider,
        modelId: "default",
        apiKeyOverride,
      });
      targetModelId = resolved.modelId;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);

    try {
      const chatModel = createChatModel({
        provider,
        modelId: targetModelId,
        temperature: 0,
        apiKeyOverride,
      });

      if (mode === "chat") {
        const res = await withProviderExecution(
          provider,
          () =>
            chatModel.invoke([new HumanMessage("Reply with OK")], {
              signal: controller.signal,
            }),
          { signal: controller.signal, maxRateLimitRetries: 0 }
        );
        const reply = extractTextContent(res.content).trim() || "(empty reply)";
        return {
          ok: true,
          data: {
            ok: true,
            modelId: targetModelId,
            latencyMs: Math.max(0, Date.now() - startedAt),
            message: `Passed: ${reply.slice(0, 80)}`,
          },
        };
      }

      if (!chatModel.bindTools) {
        return {
          ok: true,
          data: {
            ok: false,
            modelId: targetModelId,
            latencyMs: Math.max(0, Date.now() - startedAt),
            message: "Model client does not support tool binding.",
          },
        };
      }

      const pingTool = tool(
        async ({ value }: { value: string }) => `pong:${value}`,
        {
          name: "ping_check",
          description: "Trivial tool used to verify tool calling works.",
          schema: z.object({
            value: z.string().describe("Pass 'ok'"),
          }),
        }
      );

      const bound = chatModel.bindTools([pingTool]);
      const res = await withProviderExecution(
        provider,
        () =>
          bound.invoke(
            [new HumanMessage('Call the ping_check tool with value "ok".')],
            { signal: controller.signal }
          ),
        { signal: controller.signal, maxRateLimitRetries: 0 }
      );

      const calls = res.tool_calls ?? [];
      if (calls.length > 0) {
        return {
          ok: true,
          data: {
            ok: true,
            modelId: targetModelId,
            latencyMs: Math.max(0, Date.now() - startedAt),
            message: `Tool calling passed (${calls[0]?.name ?? "ping_check"}).`,
          },
        };
      }

      return {
        ok: true,
        data: {
          ok: false,
          modelId: targetModelId,
          latencyMs: Math.max(0, Date.now() - startedAt),
          message: "Model replied without invoking the tool.",
          providerError: extractTextContent(res.content).slice(0, 160),
        },
      };
    } catch (err) {
      const classified = classifyLlmError(err);
      return {
        ok: true,
        data: {
          ok: false,
          modelId: targetModelId,
          latencyMs: Math.max(0, Date.now() - startedAt),
          message: classified.userMessage,
          providerError: classified.rawMessage,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  });
}
