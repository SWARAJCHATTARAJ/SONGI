import { describe, expect, it } from "vitest";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import {
  definitionToDefaultCanvas,
  ensureCanvasState,
} from "@/modules/workflows/lib/migrate-v1";
import { canvasStateSchema } from "@/modules/workflows/lib/schema";

describe("validateCanvasGraph", () => {
  it("validates a sequential multi-agent workflow", () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "agent-1",
          type: "agent",
          position: { x: 200, y: 0 },
          data: { label: "Researcher" },
        },
        {
          id: "agent-2",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "Writer" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "agent-1" },
        { id: "e2", source: "agent-1", target: "agent-2" },
        { id: "e3", source: "agent-2", target: "end-1" },
      ],
    });

    const result = validateCanvasGraph(canvas);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.executionOrder).toEqual([
        "start-1",
        "agent-1",
        "agent-2",
        "end-1",
      ]);
    }
  });

  it("rejects router with missing branch or missing default connection", () => {
    const missingDefault = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "router-1",
          type: "router",
          position: { x: 200, y: 0 },
          data: {
            label: "Triage",
            routes: [{ id: "billing", label: "billing", condition: "bill" }],
          },
        },
        {
          id: "agent-1",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "Billing" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "router-1" },
        {
          id: "e2",
          source: "router-1",
          sourceHandle: "billing",
          target: "agent-1",
        },
        { id: "e3", source: "agent-1", target: "end-1" },
      ],
    });

    const res = validateCanvasGraph(missingDefault);
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.errors.some((e) => e.includes("default"))).toBe(true);
    }
  });

  it("validates supervisor with worker agents and done branch", () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "sup-1",
          type: "supervisor",
          position: { x: 200, y: 0 },
          data: { label: "Lead", maxSteps: 4 },
        },
        {
          id: "w1",
          type: "agent",
          position: { x: 450, y: -60 },
          data: { label: "Worker 1" },
        },
        {
          id: "w2",
          type: "agent",
          position: { x: 450, y: 60 },
          data: { label: "Worker 2" },
        },
        { id: "end-1", type: "end", position: { x: 700, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "sup-1" },
        { id: "e2", source: "sup-1", sourceHandle: "worker", target: "w1" },
        { id: "e3", source: "sup-1", sourceHandle: "worker", target: "w2" },
        { id: "e4", source: "sup-1", sourceHandle: "done", target: "end-1" },
      ],
    });

    const res = validateCanvasGraph(canvas);
    expect(res.valid).toBe(true);
  });

  it("validates parallel branches into a Merge node and rejects single-input Merge", () => {
    const parallel = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a1",
          type: "agent",
          position: { x: 200, y: -50 },
          data: { label: "A" },
        },
        {
          id: "a2",
          type: "agent",
          position: { x: 200, y: 50 },
          data: { label: "B" },
        },
        {
          id: "m1",
          type: "merge",
          position: { x: 400, y: 0 },
          data: { label: "Merge", mode: "concat" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "a1" },
        { id: "e2", source: "start-1", target: "a2" },
        { id: "e3", source: "a1", target: "m1" },
        { id: "e4", source: "a2", target: "m1" },
        { id: "e5", source: "m1", target: "end-1" },
      ],
    });

    expect(validateCanvasGraph(parallel).valid).toBe(true);

    const singleInputMerge = {
      ...parallel,
      edges: parallel.edges.filter((e) => e.id !== "e4"),
    };
    const invalidRes = validateCanvasGraph(singleInputMerge);
    expect(invalidRes.valid).toBe(false);
    if (!invalidRes.valid) {
      expect(invalidRes.errors.some((e) => e.includes("at least 2"))).toBe(true);
    }
  });

  it("allows bounded loops through Loop or Router and rejects unguarded cycles", () => {
    const boundedLoop = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "loop-1",
          type: "loop",
          position: { x: 200, y: 0 },
          data: { label: "Retry Loop", maxIterations: 3 },
        },
        {
          id: "agent-1",
          type: "agent",
          position: { x: 420, y: 0 },
          data: { label: "Worker" },
        },
        { id: "end-1", type: "end", position: { x: 640, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "loop-1" },
        { id: "e2", source: "loop-1", sourceHandle: "body", target: "agent-1" },
        { id: "e3", source: "agent-1", target: "loop-1" },
        { id: "e4", source: "loop-1", sourceHandle: "done", target: "end-1" },
      ],
    });

    const loopRes = validateCanvasGraph(boundedLoop);
    expect(loopRes.valid).toBe(true);
    if (loopRes.valid) {
      expect(loopRes.recommendedRecursionLimit).toBeGreaterThanOrEqual(25);
    }

    const unguardedCycle = canvasStateSchema.parse({
      nodes: [
        { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a1",
          type: "agent",
          position: { x: 200, y: 0 },
          data: { label: "A" },
        },
        {
          id: "a2",
          type: "agent",
          position: { x: 400, y: 0 },
          data: { label: "B" },
        },
        { id: "end-1", type: "end", position: { x: 600, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "a1" },
        { id: "e2", source: "a1", target: "a2" },
        { id: "e3", source: "a2", target: "a1" },
        { id: "e4", source: "a2", target: "end-1" },
      ],
    });

    const cycleRes = validateCanvasGraph(unguardedCycle);
    expect(cycleRes.valid).toBe(false);
    if (!cycleRes.valid) {
      expect(cycleRes.errors.some((e) => e.toLowerCase().includes("cycle"))).toBe(
        true
      );
    }
  });

  it("migrates old v1 saved definitions cleanly and passes validation", () => {
    const oldDefinition = {
      schemaVersion: 1,
      instructions: "Legacy instructions",
      model: { provider: "groq", modelId: "llama-3.3-70b-versatile" },
      tools: [{ toolId: "calculator", config: {} }],
      memory: { enabled: true },
      limits: { maxToolCalls: 4, timeoutMs: 30000 },
    };

    const migrated = ensureCanvasState({}, oldDefinition);
    expect(migrated.nodes.length).toBe(3);
    expect(validateCanvasGraph(migrated).valid).toBe(true);

    const directDefault = definitionToDefaultCanvas(oldDefinition);
    expect(directDefault.nodes[1]?.type).toBe("agent");
  });
});
