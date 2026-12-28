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
import { describe, expect, it } from "vitest";
import { compileWorkflowGraph } from "@/modules/runtime/lib/compile-workflow";
import {
  consumeRateLimit,
  type RateLimitStore,
} from "@/modules/runtime/lib/rate-limit";
import { canvasStateSchema } from "@/modules/workflows/lib/schema";

class MockChatModel extends BaseChatModel {
  private responseText: string;

  constructor(responseText: string) {
    super({});
    this.responseText = responseText;
  }

  _llmType(): string {
    return "mock-hardening";
  }

  async _generate(
    _messages: BaseMessage[],
    _options: BaseChatModelCallOptions
  ): Promise<ChatResult> {
    void _messages;
    void _options;
    return {
      generations: [
        { text: this.responseText, message: new AIMessage(this.responseText) },
      ],
    };
  }

  async *_streamResponseChunks(): AsyncGenerator<ChatGenerationChunk> {
    yield new ChatGenerationChunk({
      message: new AIMessageChunk(this.responseText),
      text: this.responseText,
    });
  }

  override bindTools() {
    return this;
  }
}

describe("rate limiting and per-run caps", () => {
  it("enforces per-user run limits and resets when window expires", async () => {
    const map = new Map<string, { count: number; resetAt: Date }>();
    const store: RateLimitStore = {
      async get(key) {
        return map.get(key) ?? null;
      },
      async upsert(key, count, resetAt) {
        map.set(key, { count, resetAt });
      },
    };

    const t0 = new Date("2026-12-01T10:00:00Z");
    const r1 = await consumeRateLimit({
      key: "run:u1",
      limit: 2,
      windowMs: 60_000,
      now: t0,
      store,
    });
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = await consumeRateLimit({
      key: "run:u1",
      limit: 2,
      windowMs: 60_000,
      now: new Date(t0.getTime() + 1000),
      store,
    });
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    const r3 = await consumeRateLimit({
      key: "run:u1",
      limit: 2,
      windowMs: 60_000,
      now: new Date(t0.getTime() + 2000),
      store,
    });
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBe(58);

    const r4 = await consumeRateLimit({
      key: "run:u1",
      limit: 2,
      windowMs: 60_000,
      now: new Date(t0.getTime() + 61_000),
      store,
    });
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("stops workflow execution when maxNodeExecutions cap is exceeded", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a1",
          type: "agent",
          position: { x: 200, y: 0 },
          data: { label: "Agent 1" },
        },
        {
          id: "a2",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "Agent 2" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "a1" },
        { id: "e2", source: "a1", target: "a2" },
        { id: "e3", source: "a2", target: "end-1" },
      ],
    });

    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      maxNodeExecutions: 2,
      modelFactory: () => new MockChatModel("ok"),
    });

    await expect(
      compiled.invoke({
        messages: [new HumanMessage("hi")],
        lastOutput: "",
        outputs: {},
        loopCounts: {},
        supervisorSteps: {},
        routeDecisions: {},
        approvalDecisions: {},
        nodeExecutions: 0,
      })
    ).rejects.toThrow(/node executions/i);
  });

  it("stops workflow execution when maxTokens cap is exceeded", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a1",
          type: "agent",
          position: { x: 200, y: 0 },
          data: { label: "Verbose" },
        },
        { id: "end-1", type: "end", position: { x: 400, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "a1" },
        { id: "e2", source: "a1", target: "end-1" },
      ],
    });

    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      maxTokens: 20,
      modelFactory: () => new MockChatModel("x".repeat(400)),
    });

    await expect(
      compiled.invoke({
        messages: [new HumanMessage("hi")],
        lastOutput: "",
        outputs: {},
        loopCounts: {},
        supervisorSteps: {},
        routeDecisions: {},
        approvalDecisions: {},
        nodeExecutions: 0,
      })
    ).rejects.toThrow(/tokens/i);
  });
});
