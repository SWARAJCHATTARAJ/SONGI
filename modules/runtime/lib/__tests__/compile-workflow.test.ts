import {
  BaseChatModel,
  type BaseChatModelCallOptions,
} from "@langchain/core/language_models/chat_models";
import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { ChatGenerationChunk, type ChatResult } from "@langchain/core/outputs";
import { Command, MemorySaver } from "@langchain/langgraph";
import { describe, expect, it } from "vitest";
import { compileWorkflowGraph } from "@/modules/runtime/lib/compile-workflow";
import { extractTextContent } from "@/modules/runtime/lib/run-agent-node";
import type { StreamEmitter } from "@/modules/runtime/lib/run-agent-node";
import { ensureCanvasState } from "@/modules/workflows/lib/migrate-v1";
import {
  canvasStateSchema,
  type MessageNodeSegment,
  type ToolEvent,
} from "@/modules/workflows/lib/schema";

class MockChatModel extends BaseChatModel {
  private handler: (messages: BaseMessage[]) => string;

  constructor(handler: (messages: BaseMessage[]) => string) {
    super({});
    this.handler = handler;
  }

  _llmType(): string {
    return "mock-chat";
  }

  async _generate(
    messages: BaseMessage[],
    _options: BaseChatModelCallOptions
  ): Promise<ChatResult> {
    void _options;
    const text = this.handler(messages);
    return {
      generations: [{ text, message: new AIMessage(text) }],
    };
  }

  async *_streamResponseChunks(
    messages: BaseMessage[]
  ): AsyncGenerator<ChatGenerationChunk> {
    const text = this.handler(messages);
    yield new ChatGenerationChunk({
      message: new AIMessageChunk(text),
      text,
    });
  }

  override withStructuredOutput: BaseChatModel["withStructuredOutput"] = () => {
    throw new Error("Mock model uses JSON fallback");
  };

  override bindTools() {
    return this;
  }
}

function createInitialState(userMessage: string) {
  return {
    messages: [new HumanMessage(userMessage)],
    lastOutput: "",
    outputs: {},
    loopCounts: {},
    supervisorSteps: {},
    routeDecisions: {},
    approvalDecisions: {},
    nodeExecutions: 0,
  };
}

describe("compileWorkflowGraph", () => {
  it("runs sequential Agent nodes with shared outputs and tagged tokens", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "res",
          type: "agent",
          position: { x: 200, y: 0 },
          data: { label: "Researcher", instructions: "Research facts" },
        },
        {
          id: "wri",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "Writer", instructions: "Write summary" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "res" },
        { id: "e2", source: "res", target: "wri" },
        { id: "e3", source: "wri", target: "end-1" },
      ],
    });

    const events: Array<{ nodeId?: string; nodeName?: string; type: string }> =
      [];
    const segments: MessageNodeSegment[] = [];
    const emit: StreamEmitter = (ev) => {
      if (ev.type === "token") {
        events.push({
          type: ev.type,
          nodeId: ev.nodeId,
          nodeName: ev.nodeName,
        });
      }
    };

    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      collectedSegments: segments,
      emit,
      modelFactory: () =>
        new MockChatModel((msgs) => {
          const sys = msgs.find((m) => m instanceof SystemMessage);
          const sysText = sys ? extractTextContent(sys.content) : "";
          return sysText.includes("Research")
            ? "fact-1"
            : "draft-based-on-fact-1";
        }),
    });

    const finalState = await compiled.invoke(createInitialState("Topic X"));
    expect(finalState.outputs["res"]).toBe("fact-1");
    expect(finalState.outputs["wri"]).toBe("draft-based-on-fact-1");
    expect(finalState.lastOutput).toBe("draft-based-on-fact-1");
    expect(segments.map((s) => s.nodeName)).toEqual(["Researcher", "Writer"]);
    expect(
      events.some((e) => e.nodeId === "res" && e.nodeName === "Researcher")
    ).toBe(true);
    expect(
      events.some((e) => e.nodeId === "wri" && e.nodeName === "Writer")
    ).toBe(true);
  });

  it("routes requests conditionally in rule and LLM modes", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "router-1",
          type: "router",
          position: { x: 200, y: 0 },
          data: {
            label: "Triage",
            mode: "rule",
            routes: [
              { id: "billing", label: "billing", condition: "invoice, refund" },
              { id: "tech", label: "tech", condition: "bug, error" },
            ],
          },
        },
        {
          id: "bill-agent",
          type: "agent",
          position: { x: 450, y: -50 },
          data: { label: "Billing", instructions: "Billing agent" },
        },
        {
          id: "tech-agent",
          type: "agent",
          position: { x: 450, y: 0 },
          data: { label: "Tech", instructions: "Tech agent" },
        },
        {
          id: "gen-agent",
          type: "agent",
          position: { x: 450, y: 50 },
          data: { label: "General", instructions: "General agent" },
        },
        { id: "end-1", type: "end", position: { x: 700, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "router-1" },
        {
          id: "e2",
          source: "router-1",
          sourceHandle: "billing",
          target: "bill-agent",
        },
        {
          id: "e3",
          source: "router-1",
          sourceHandle: "tech",
          target: "tech-agent",
        },
        {
          id: "e4",
          source: "router-1",
          sourceHandle: "default",
          target: "gen-agent",
        },
        { id: "e5", source: "bill-agent", target: "end-1" },
        { id: "e6", source: "tech-agent", target: "end-1" },
        { id: "e7", source: "gen-agent", target: "end-1" },
      ],
    });

    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      modelFactory: () =>
        new MockChatModel((msgs) => {
          const sys = msgs.find((m) => m instanceof SystemMessage);
          return sys ? extractTextContent(sys.content) : "";
        }),
    });

    const res = await compiled.invoke(
      createInitialState("Need an invoice refund")
    );
    expect(res.lastOutput).toBe("Billing agent");
    expect(res.outputs["tech-agent"]).toBeUndefined();
  });

  it("runs supervisor with workers and enforces maxSteps", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "sup-1",
          type: "supervisor",
          position: { x: 200, y: 0 },
          data: { label: "Boss", maxSteps: 2 },
        },
        {
          id: "w-alpha",
          type: "agent",
          position: { x: 450, y: -40 },
          data: { label: "Alpha", instructions: "Alpha worker" },
        },
        {
          id: "w-beta",
          type: "agent",
          position: { x: 450, y: 40 },
          data: { label: "Beta", instructions: "Beta worker" },
        },
        { id: "end-1", type: "end", position: { x: 700, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "sup-1" },
        { id: "e2", source: "sup-1", sourceHandle: "worker", target: "w-alpha" },
        { id: "e3", source: "sup-1", sourceHandle: "worker", target: "w-beta" },
        { id: "e4", source: "sup-1", sourceHandle: "done", target: "end-1" },
      ],
    });

    let supCall = 0;
    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      modelFactory: () =>
        new MockChatModel((msgs) => {
          const sys = msgs.find((m) => m instanceof SystemMessage);
          const sysText = sys ? extractTextContent(sys.content) : "";
          if (sysText.includes("Available workers")) {
            supCall += 1;
            if (supCall === 1) {
              return JSON.stringify({ next: "Alpha", instruction: "Go" });
            }
            return JSON.stringify({ next: "Beta", instruction: "Finish up" });
          }
          return sysText.includes("Alpha") ? "alpha-done" : "beta-done";
        }),
    });

    const finalState = await compiled.invoke(createInitialState("Run team"));
    expect(finalState.outputs["w-alpha"]).toBe("alpha-done");
    expect(finalState.outputs["w-beta"]).toBe("beta-done");
    expect(finalState.supervisorSteps["sup-1"]).toBe(3);
  });

  it("executes parallel branches and merges outputs", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a1",
          type: "agent",
          position: { x: 200, y: -50 },
          data: { label: "Left", instructions: "Left" },
        },
        {
          id: "a2",
          type: "agent",
          position: { x: 200, y: 50 },
          data: { label: "Right", instructions: "Right" },
        },
        {
          id: "m1",
          type: "merge",
          position: { x: 420, y: 0 },
          data: { label: "Join", mode: "concat" },
        },
        { id: "end-1", type: "end", position: { x: 640, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "a1" },
        { id: "e2", source: "start-1", target: "a2" },
        { id: "e3", source: "a1", target: "m1" },
        { id: "e4", source: "a2", target: "m1" },
        { id: "e5", source: "m1", target: "end-1" },
      ],
    });

    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      modelFactory: () =>
        new MockChatModel((msgs) => {
          const sys = msgs.find((m) => m instanceof SystemMessage);
          return sys ? `out:${extractTextContent(sys.content)}` : "";
        }),
    });

    const finalState = await compiled.invoke(createInitialState("Parallel go"));
    expect(finalState.lastOutput).toContain("### Left\nout:Left");
    expect(finalState.lastOutput).toContain("### Right\nout:Right");
  });

  it("runs a bounded Loop node up to maxIterations", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "loop-1",
          type: "loop",
          position: { x: 200, y: 0 },
          data: { label: "Loop", maxIterations: 3 },
        },
        {
          id: "worker",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "Counter", instructions: "Step" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "loop-1" },
        { id: "e2", source: "loop-1", sourceHandle: "body", target: "worker" },
        { id: "e3", source: "worker", target: "loop-1" },
        { id: "e4", source: "loop-1", sourceHandle: "done", target: "end-1" },
      ],
    });

    let runs = 0;
    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      modelFactory: () =>
        new MockChatModel(() => {
          runs += 1;
          return `pass-${runs}`;
        }),
    });

    const finalState = await compiled.invoke(createInitialState("Repeat"), {
      recursionLimit: 30,
    });
    expect(runs).toBe(3);
    expect(finalState.loopCounts["loop-1"]).toBe(3);
    expect(finalState.lastOutput).toBe("pass-3");
  });

  it("executes standalone Tool node with template mapping", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "tool-1",
          type: "tool",
          position: { x: 220, y: 0 },
          data: {
            label: "Calc",
            toolId: "calculator",
            inputMapping: { expression: "{{input}}" },
          },
        },
        { id: "end-1", type: "end", position: { x: 440, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "tool-1" },
        { id: "e2", source: "tool-1", target: "end-1" },
      ],
    });

    const toolEvents: ToolEvent[] = [];
    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: toolEvents,
    });

    const finalState = await compiled.invoke(createInitialState("6 * 7"));
    expect(finalState.lastOutput).toBe("6 * 7 = 42");
    expect(toolEvents).toHaveLength(1);
    expect(toolEvents[0]?.status).toBe("completed");
  });

  it("pauses on Approval node interrupt and resumes via Command", async () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "approve-1",
          type: "approval",
          position: { x: 200, y: 0 },
          data: { label: "Gate", prompt: "Proceed?" },
        },
        {
          id: "agent-1",
          type: "agent",
          position: { x: 440, y: 0 },
          data: { label: "After", instructions: "Approved step" },
        },
        { id: "end-1", type: "end", position: { x: 680, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "approve-1" },
        {
          id: "e2",
          source: "approve-1",
          sourceHandle: "approved",
          target: "agent-1",
        },
        { id: "e3", source: "agent-1", target: "end-1" },
      ],
    });

    const saver = new MemorySaver();
    const compiled = compileWorkflowGraph(canvas, {
      userId: "u1",
      collectedToolEvents: [],
      checkpointer: saver,
      modelFactory: () => new MockChatModel(() => "completed-after-approval"),
    });

    const cfg = { configurable: { thread_id: "approval-thread-1" } };
    const paused = (await compiled.invoke(
      createInitialState("Start"),
      cfg
    )) as unknown as Record<string, unknown>;
    expect(Array.isArray(paused["__interrupt__"])).toBe(true);

    const resumed = await compiled.invoke(
      new Command({ resume: { approved: true } }),
      cfg
    );
    expect(resumed.lastOutput).toBe("completed-after-approval");
  });

  it("compiles and runs migrated v1 saved definitions", async () => {
    const migrated = ensureCanvasState(null, {
      schemaVersion: 1,
      instructions: "Old agent",
      model: { provider: "groq", modelId: "llama-3.3-70b-versatile" },
      tools: [],
      memory: { enabled: false },
      limits: { maxToolCalls: 3, timeoutMs: 30000 },
    });

    const compiled = compileWorkflowGraph(migrated, {
      userId: "u1",
      collectedToolEvents: [],
      modelFactory: () => new MockChatModel(() => "legacy-ok"),
    });

    const res = await compiled.invoke(createInitialState("Hello"));
    expect(res.lastOutput).toBe("legacy-ok");
  });
});
