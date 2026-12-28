import type { Edge, Node, Viewport } from "@xyflow/react";
import {
  agentDefinitionSchema,
  canvasStateSchema,
  type AgentDefinition,
  type AgentNodeData,
  type CanvasNode,
  type CanvasState,
} from "@/modules/workflows/lib/schema";

export type FlowNode = Node<Record<string, unknown>>;
export type FlowEdge = Edge;

export function canvasStateToFlow(state: CanvasState): {
  nodes: FlowNode[];
  edges: FlowEdge[];
  viewport?: Viewport;
} {
  return {
    nodes: state.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
    })),
    edges: state.edges.map((edge) => ({
      id: edge.id,
      type: "songi",
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? undefined,
      targetHandle: edge.targetHandle ?? undefined,
      label: edge.label,
    })),
    viewport: state.viewport,
  };
}

export function flowToCanvasState(
  nodes: FlowNode[],
  edges: FlowEdge[],
  viewport?: Viewport
): CanvasState {
  const rawNodes = nodes.map((node) => ({
    id: node.id,
    type: node.type ?? "agent",
    position: node.position,
    data: node.data ?? {},
  }));

  const rawEdges = edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
    label: typeof edge.label === "string" ? edge.label : undefined,
  }));

  return canvasStateSchema.parse({
    nodes: rawNodes,
    edges: rawEdges,
    viewport,
  });
}

export function canvasStateToDefinition(state: CanvasState): AgentDefinition {
  const agentNodes = state.nodes.filter(
    (node): node is Extract<CanvasNode, { type: "agent" }> =>
      node.type === "agent"
  );

  const primary: AgentNodeData | undefined = agentNodes[0]?.data;

  if (!primary) {
    return agentDefinitionSchema.parse({});
  }

  return agentDefinitionSchema.parse({
    schemaVersion: 1,
    instructions: primary.instructions,
    model: {
      provider: primary.provider,
      modelId: primary.modelId,
    },
    tools: primary.tools,
    memory: { enabled: primary.memoryEnabled },
    limits: {
      maxToolCalls: primary.maxToolCalls,
      timeoutMs: primary.timeoutMs,
    },
    github: primary.github,
  });
}
