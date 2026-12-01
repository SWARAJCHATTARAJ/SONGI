import {
  agentDefinitionSchema,
  canvasStateSchema,
  type AgentDefinition,
  type CanvasState,
} from "./schema";

/**
 * Converts a v1 AgentDefinition into a default 3-node Start -> Agent -> End canvas.
 */
export function definitionToDefaultCanvas(rawDefinition: unknown): CanvasState {
  const def: AgentDefinition = agentDefinitionSchema.parse(rawDefinition ?? {});

  return {
    nodes: [
      {
        id: "start-1",
        type: "start",
        position: { x: 80, y: 180 },
        data: { label: "Start" },
      },
      {
        id: "agent-1",
        type: "agent",
        position: { x: 340, y: 140 },
        data: {
          label: "Agent",
          instructions: def.instructions,
          provider: def.model.provider,
          modelId: def.model.modelId,
          tools: def.tools,
          memoryEnabled: def.memory.enabled,
          maxToolCalls: def.limits.maxToolCalls,
          timeoutMs: def.limits.timeoutMs,
          github: def.github,
        },
      },
      {
        id: "end-1",
        type: "end",
        position: { x: 680, y: 180 },
        data: { label: "End" },
      },
    ],
    edges: [
      {
        id: "edge-start-1-agent-1",
        source: "start-1",
        target: "agent-1",
      },
      {
        id: "edge-agent-1-end-1",
        source: "agent-1",
        target: "end-1",
      },
    ],
  };
}

/**
 * Validates stored canvas JSON from the database or migrates from v1 draftDefinition
 * when the canvas has not yet been initialized.
 */
export function ensureCanvasState(
  rawCanvas: unknown,
  rawDefinition: unknown
): CanvasState {
  const parsed = canvasStateSchema.safeParse(rawCanvas);
  if (parsed.success && parsed.data.nodes.length > 0) {
    return parsed.data;
  }
  return definitionToDefaultCanvas(rawDefinition);
}
