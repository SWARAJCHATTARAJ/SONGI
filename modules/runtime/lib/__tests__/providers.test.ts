import {
  BaseChatModel,
  type BaseChatModelCallOptions,
} from "@langchain/core/language_models/chat_models";
import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { ChatGenerationChunk, type ChatResult } from "@langchain/core/outputs";
import { afterEach, describe, expect, it } from "vitest";
import {
  clearModelsCache,
  isChatModelCandidate,
  listProviderModels,
  pickSmallModel,
  resolveRuntimeModel,
} from "@/modules/runtime/lib/list-models";
import { classifyLlmError } from "@/modules/runtime/lib/llm-errors";
import {
  getActiveProviderCount,
  resetProviderLimiterForTests,
  withProviderExecution,
} from "@/modules/runtime/lib/provider-limiter";
import { runAgentNode } from "@/modules/runtime/lib/run-agent-node";
import { ensureCanvasState } from "@/modules/workflows/lib/migrate-v1";
import { agentNodeDataSchema, llmProviderSchema } from "@/modules/workflows/lib/schema";

afterEach(() => {
  clearModelsCache();
  resetProviderLimiterForTests();
  delete process.env.GROQ_API_KEY;
  delete process.env.GROQ_DEFAULT_MODEL;
  delete process.env.NVIDIA_API_KEY;
  delete process.env.NVIDIA_DEFAULT_MODEL;
});

describe("providers, model listing, errors, limits, and reasoning isolation", () => {
  it("restricts providers to groq and nvidia and migrates legacy openai definitions", () => {
    expect(llmProviderSchema.safeParse("groq").success).toBe(true);
    expect(llmProviderSchema.safeParse("nvidia").success).toBe(true);
    expect(llmProviderSchema.safeParse("openai").success).toBe(false);

    const migrated = ensureCanvasState(
      {
        nodes: [
          { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
          {
            id: "a1",
            type: "agent",
            position: { x: 200, y: 0 },
            data: {
              label: "Old OpenAI",
              provider: "openai",
              modelId: "gpt-4o-mini",
            },
          },
          { id: "end-1", type: "end", position: { x: 400, y: 0 }, data: {} },
        ],
        edges: [
          { id: "e1", source: "start-1", target: "a1" },
          { id: "e2", source: "a1", target: "end-1" },
        ],
      },
      {}
    );
    const agentNode = migrated.nodes.find((n) => n.id === "a1");
    expect(agentNode?.type).toBe("agent");
    if (agentNode?.type === "agent") {
      expect(agentNode.data.provider).toBe("groq");
      expect(agentNode.data.modelId).toBe("default");
    }
  });

  it("filters out non-chat models and caches fetched list for 10 minutes", async () => {
    process.env.GROQ_API_KEY = "gsk_test_123";
    let fetchCalls = 0;

    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: "openai/gpt-oss-120b", object: "model", active: true },
            { id: "openai/gpt-oss-20b", object: "model", active: true },
            { id: "whisper-large-v3", object: "model", active: true },
            { id: "playai-tts", object: "model", active: true },
            { id: "llama-guard-3-8b", object: "model", active: true },
            { id: "text-embedding-ada", type: "embedding", active: true },
            { id: "vision-only-model", modality: "vision-only", active: true },
            { id: "inactive-model", active: false },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const first = await listProviderModels({
      provider: "groq",
      fetchImpl: mockFetch,
    });
    expect(first.source).toBe("api");
    expect(first.models.map((m) => m.id)).toEqual([
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
    ]);
    expect(first.defaultModelId).toBe("openai/gpt-oss-120b");
    expect(first.models.every((m) => m.verified)).toBe(true);

    // Second call uses 10-minute cache
    const second = await listProviderModels({
      provider: "groq",
      fetchImpl: mockFetch,
    });
    expect(second.models).toHaveLength(2);
    expect(fetchCalls).toBe(1);

    expect(isChatModelCandidate({ id: "whisper-large-v3-turbo" })).toBe(false);
    expect(isChatModelCandidate({ id: "canopylabs/orpheus-v1-english" })).toBe(
      false
    );
    expect(pickSmallModel(first.models)).toBe("openai/gpt-oss-20b");
  });

  it("falls back to static unverified models when fetch fails or key is missing", async () => {
    const noKeyGroq = await listProviderModels({ provider: "groq" });
    expect(noKeyGroq.source).toBe("fallback");
    expect(noKeyGroq.models.map((m) => m.id)).toEqual([
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
    ]);
    expect(noKeyGroq.models.every((m) => !m.verified)).toBe(true);

    process.env.NVIDIA_API_KEY = "nvapi-test";
    const failingFetch: typeof fetch = async () =>
      new Response("Service down", { status: 503 });
    const nvidiaFallback = await listProviderModels({
      provider: "nvidia",
      fetchImpl: failingFetch,
    });
    expect(nvidiaFallback.source).toBe("fallback");
    expect(nvidiaFallback.models.map((m) => m.id)).toEqual([
      "moonshotai/kimi-k3.1-pro",
    ]);
    expect(nvidiaFallback.models[0]?.verified).toBe(false);
    expect(nvidiaFallback.error).toContain("503");
  });

  it("falls back unavailable saved models like llama-3.3-70b-versatile to default", async () => {
    process.env.GROQ_API_KEY = "gsk_test_456";
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          data: [{ id: "qwen/qwen3-32b", active: true }],
        }),
        { status: 200 }
      );

    const resolved = await resolveRuntimeModel({
      provider: "groq",
      modelId: "llama-3.3-70b-versatile",
      fetchImpl: mockFetch,
    });
    expect(resolved.modelId).toBe("qwen/qwen3-32b");
    expect(resolved.fallbackFrom).toBe("llama-3.3-70b-versatile");
  });

  it("classifies 404 model_not_found, 401, 429 retry-after, and 5xx/timeouts", () => {
    const e404 = classifyLlmError({
      status: 404,
      code: "model_not_found",
      message: "The model `llama-3.3-70b-versatile` does not exist",
    });
    expect(e404.code).toBe("model_not_found");
    expect(e404.userMessage).toBe(
      "This model isn't available on your account. Pick another one in Settings."
    );
    expect(e404.retryable).toBe(false);

    const e401 = classifyLlmError({ status: 401, message: "Invalid API key" });
    expect(e401.code).toBe("unauthorized");
    expect(e401.retryable).toBe(false);

    const e429 = classifyLlmError({
      status: 429,
      headers: { "retry-after": "14" },
      message: "Too many requests",
    });
    expect(e429.code).toBe("rate_limit");
    expect(e429.retryAfterSeconds).toBe(14);
    expect(e429.userMessage).toContain("14s");
    expect(e429.retryable).toBe(true);

    const e503 = classifyLlmError({ status: 503, message: "Bad gateway" });
    expect(e503.code).toBe("server_error");
    expect(e503.retryable).toBe(true);

    const eTimeout = classifyLlmError(new Error("Request timed out"));
    expect(eTimeout.code).toBe("timeout");
    expect(eTimeout.retryable).toBe(true);
  });

  it("enforces per-provider concurrency limit and retries 429 with backoff", async () => {
    let peak = 0;
    let active = 0;

    await Promise.all(
      [1, 2, 3, 4].map((idx) =>
        withProviderExecution(
          "groq",
          async () => {
            active += 1;
            peak = Math.max(peak, active);
            expect(getActiveProviderCount("groq")).toBeLessThanOrEqual(2);
            await new Promise((r) => setTimeout(r, 20));
            active -= 1;
            return idx;
          },
          { concurrencyLimit: 2 }
        )
      )
    );
    expect(peak).toBe(2);

    let attempts = 0;
    const retried = await withProviderExecution(
      "nvidia",
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw Object.assign(new Error("Rate limit reached"), { status: 429 });
        }
        return "ok";
      },
      { maxRateLimitRetries: 2, baseBackoffMs: 10 }
    );
    expect(retried).toBe("ok");
    expect(attempts).toBe(2);
  });

  it("never leaks NVIDIA reasoning_content or thinking blocks into chat or history", async () => {
    class ReasoningMockModel extends BaseChatModel {
      _llmType() {
        return "mock-reasoning";
      }
      async _generate(): Promise<ChatResult> {
        return {
          generations: [{ text: "Final answer", message: new AIMessage("Final answer") }],
        };
      }
      async *_streamResponseChunks(
        _messages: BaseMessage[],
        _options: BaseChatModelCallOptions
      ): AsyncGenerator<ChatGenerationChunk> {
        void _messages;
        void _options;
        yield new ChatGenerationChunk({
          text: "",
          message: new AIMessageChunk({
            content: [{ type: "thinking", thinking: "secret chain of thought" }],
            additional_kwargs: {
              reasoning_content: "hidden internal reasoning",
            },
          }),
        });
        yield new ChatGenerationChunk({
          text: "Final answer",
          message: new AIMessageChunk({
            content: [{ type: "text", text: "Final answer" }],
            additional_kwargs: {
              reasoning_content: "more hidden reasoning",
            },
          }),
        });
      }
    }

    const streamedTokens: string[] = [];
    const segments: Array<{ nodeId: string; nodeName: string; content: string }> = [];
    const res = await runAgentNode({
      nodeId: "n1",
      data: agentNodeDataSchema.parse({
        label: "NVIDIA Agent",
        provider: "nvidia",
        modelId: "moonshotai/kimi-k3.1-pro",
      }),
      messages: [new HumanMessage("Hello")],
      userId: "u1",
      emit: (ev) => {
        if (ev.type === "token") streamedTokens.push(ev.delta);
      },
      collectedToolEvents: [],
      collectedSegments: segments,
      modelFactory: () => new ReasoningMockModel({}),
    });

    expect(streamedTokens.join("")).toBe("Final answer");
    expect(res.text).toBe("Final answer");
    expect(res.aiMessage.content).toBe("Final answer");
    expect(JSON.stringify(segments)).not.toContain("hidden internal reasoning");
    expect(JSON.stringify(segments)).not.toContain("secret chain of thought");
    expect(JSON.stringify(res.aiMessage)).not.toContain("hidden internal reasoning");
  });
});
