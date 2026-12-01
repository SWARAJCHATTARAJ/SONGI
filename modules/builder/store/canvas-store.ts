"use client";

import {
  addEdge,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
} from "@xyflow/react";
import { create } from "zustand";
import type { AgentFaceState } from "@/components/agent-face";
import {
  canvasStateToFlow,
  type FlowEdge,
  type FlowNode,
} from "@/modules/builder/lib/serialize";
import {
  agentNodeDataSchema,
  type AgentNodeData,
  type CanvasState,
} from "@/modules/workflows/lib/schema";

type CanvasStoreState = {
  agentId: string | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeId: string | null;
  isDirty: boolean;
  isRunActive: boolean;
  activeNodeId: string | null;
  runFaceState: AgentFaceState;
  initFromCanvas: (agentId: string, canvas: CanvasState) => void;
  onNodesChange: (changes: NodeChangeset<FlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<FlowEdge>) => void;
  onConnect: (connection: Connection) => void;
  selectNode: (nodeId: string | null) => void;
  addNode: (type: "start" | "agent" | "end") => void;
  deleteNode: (nodeId: string) => void;
  updateNodeData: (
    nodeId: string,
    patch: Partial<AgentNodeData> | { label: string }
  ) => void;
  markSaved: () => void;
  setRunVisualState: (patch: {
    isRunActive?: boolean;
    activeNodeId?: string | null;
    runFaceState?: AgentFaceState;
  }) => void;
};

function createNodeId(type: string): string {
  return `${type}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export const useCanvasStore = create<CanvasStoreState>((set, get) => ({
  agentId: null,
  nodes: [],
  edges: [],
  selectedNodeId: null,
  isDirty: false,
  isRunActive: false,
  activeNodeId: null,
  runFaceState: "idle",

  initFromCanvas: (agentId, canvas) => {
    const flow = canvasStateToFlow(canvas);
    const defaultSelected =
      flow.nodes.find((n) => n.type === "agent")?.id ?? flow.nodes[0]?.id ?? null;

    set({
      agentId,
      nodes: flow.nodes,
      edges: flow.edges,
      selectedNodeId: defaultSelected,
      isDirty: false,
      isRunActive: false,
      activeNodeId: null,
      runFaceState: "idle",
    });
  },

  onNodesChange: (changes) => {
    const hasMeaningfulChange = changes
      .toArray()
      .some((c) => c.type !== "select" && c.type !== "dimensions");
    set((state) => ({
      nodes: changes.applyTo(state.nodes),
      isDirty: hasMeaningfulChange ? true : state.isDirty,
    }));
  },

  onEdgesChange: (changes) => {
    const hasMeaningfulChange = changes
      .toArray()
      .some((c) => c.type !== "select");
    set((state) => ({
      edges: changes.applyTo(state.edges),
      isDirty: hasMeaningfulChange ? true : state.isDirty,
    }));
  },

  onConnect: (connection) => {
    set((state) => ({
      edges: addEdge(
        {
          ...connection,
          type: "songi",
          id: `edge-${connection.source}-${connection.target}-${Date.now().toString(36)}`,
        },
        state.edges
      ),
      isDirty: true,
    }));
  },

  selectNode: (nodeId) => {
    set({ selectedNodeId: nodeId });
  },

  addNode: (type) => {
    const { nodes } = get();
    const id = createNodeId(type);
    const offset = (nodes.length % 5) * 40;

    const data: Record<string, unknown> =
      type === "start"
        ? { label: "Start" }
        : type === "end"
          ? { label: "End" }
          : agentNodeDataSchema.parse({
              label: `Agent ${nodes.filter((n) => n.type === "agent").length + 1}`,
            });

    const newNode: FlowNode = {
      id,
      type,
      position: { x: 240 + offset, y: 120 + offset },
      data,
    };

    set({
      nodes: [...nodes, newNode],
      selectedNodeId: id,
      isDirty: true,
    });
  },

  deleteNode: (nodeId) => {
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== nodeId),
      edges: state.edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId
      ),
      selectedNodeId:
        state.selectedNodeId === nodeId ? null : state.selectedNodeId,
      isDirty: true,
    }));
  },

  updateNodeData: (nodeId, patch) => {
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, ...patch } }
          : node
      ),
      isDirty: true,
    }));
  },

  markSaved: () => {
    set({ isDirty: false });
  },

  setRunVisualState: (patch) => {
    set((state) => ({
      isRunActive: patch.isRunActive ?? state.isRunActive,
      activeNodeId:
        patch.activeNodeId !== undefined
          ? patch.activeNodeId
          : state.activeNodeId,
      runFaceState: patch.runFaceState ?? state.runFaceState,
    }));
  },
}));
