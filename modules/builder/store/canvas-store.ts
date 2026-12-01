"use client";

import {
  addEdge,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
} from "@xyflow/react";
import { create } from "zustand";
import type { AgentFaceState } from "@/components/agent-face";
import type { LatestNodeStatusDto } from "@/modules/agents/actions/automation";
import {
  canvasStateToFlow,
  type FlowEdge,
  type FlowNode,
} from "@/modules/builder/lib/serialize";
import { modelToolTestKey } from "@/modules/builder/lib/models";
import type { LlmProvider } from "@/modules/workflows/lib/schema";
import {
  agentNodeDataSchema,
  approvalNodeDataSchema,
  emailNodeDataSchema,
  endNodeDataSchema,
  forEachNodeDataSchema,
  httpRequestNodeDataSchema,
  knowledgeNodeDataSchema,
  loopNodeDataSchema,
  mergeNodeDataSchema,
  routerNodeDataSchema,
  sheetsNodeDataSchema,
  slackNodeDataSchema,
  startNodeDataSchema,
  supervisorNodeDataSchema,
  toolNodeDataSchema,
  triggerNodeDataSchema,
  type CanvasNodeType,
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
  latestNodeStatuses: LatestNodeStatusDto;
  inspectedNodeId: string | null;
  toolTestResults: Record<string, "passed" | "failed">;
  toolTestHydrated: boolean;
  initFromCanvas: (agentId: string, canvas: CanvasState) => void;
  onNodesChange: (changes: NodeChangeset<FlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<FlowEdge>) => void;
  onConnect: (connection: Connection) => void;
  selectNode: (nodeId: string | null) => void;
  addNode: (type: CanvasNodeType) => void;
  deleteNode: (nodeId: string) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  markSaved: () => void;
  setLatestNodeStatuses: (statuses: LatestNodeStatusDto) => void;
  setInspectedNodeId: (nodeId: string | null) => void;
  hydrateToolTestResults: () => void;
  setToolTestResult: (
    provider: LlmProvider,
    modelId: string,
    status: "passed" | "failed"
  ) => void;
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

function defaultNodeData(
  type: CanvasNodeType,
  existingNodes: FlowNode[]
): Record<string, unknown> {
  const count = existingNodes.filter((n) => n.type === type).length + 1;
  switch (type) {
    case "start":
      return startNodeDataSchema.parse({ label: "Start" });
    case "trigger":
      return triggerNodeDataSchema.parse({ label: "Trigger" });
    case "end":
      return endNodeDataSchema.parse({ label: "End" });
    case "agent":
      return agentNodeDataSchema.parse({ label: `Agent ${count}` });
    case "router":
      return routerNodeDataSchema.parse({ label: `Router ${count}` });
    case "supervisor":
      return supervisorNodeDataSchema.parse({ label: `Supervisor ${count}` });
    case "merge":
      return mergeNodeDataSchema.parse({ label: `Merge ${count}` });
    case "loop":
      return loopNodeDataSchema.parse({ label: `Loop ${count}` });
    case "tool":
      return toolNodeDataSchema.parse({ label: `Tool ${count}` });
    case "approval":
      return approvalNodeDataSchema.parse({ label: `Approval ${count}` });
    case "knowledge":
      return knowledgeNodeDataSchema.parse({ label: `Knowledge ${count}` });
    case "slack":
      return slackNodeDataSchema.parse({ label: `Slack ${count}` });
    case "email":
      return emailNodeDataSchema.parse({ label: `Email ${count}` });
    case "sheets":
      return sheetsNodeDataSchema.parse({ label: `Sheets ${count}` });
    case "http_request":
      return httpRequestNodeDataSchema.parse({ label: `HTTP ${count}` });
    case "for_each":
      return forEachNodeDataSchema.parse({ label: `For Each ${count}` });
  }
}

function resolveEdgeLabel(
  sourceNode: FlowNode | undefined,
  sourceHandle: string | null | undefined
): string | undefined {
  if (!sourceNode || !sourceHandle) return undefined;
  if (sourceHandle === "error") return "error";
  if (sourceNode.type === "router") {
    const parsed = routerNodeDataSchema.safeParse(sourceNode.data);
    if (sourceHandle === "default") return "default";
    if (parsed.success) {
      const route = parsed.data.routes.find((r) => r.id === sourceHandle);
      return route?.label ?? sourceHandle;
    }
  }
  if (
    sourceNode.type === "supervisor" ||
    sourceNode.type === "loop" ||
    sourceNode.type === "for_each" ||
    sourceNode.type === "approval"
  ) {
    return sourceHandle;
  }
  return undefined;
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
  latestNodeStatuses: {},
  inspectedNodeId: null,
  toolTestResults: {},
  toolTestHydrated: false,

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
      inspectedNodeId: null,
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
    set((state) => {
      const sourceNode = state.nodes.find((n) => n.id === connection.source);
      const label = resolveEdgeLabel(sourceNode, connection.sourceHandle);
      return {
        edges: addEdge(
          {
            ...connection,
            type: "songi",
            label,
            id: `edge-${connection.source}-${connection.sourceHandle ?? "out"}-${connection.target}-${Date.now().toString(36)}`,
          },
          state.edges
        ),
        isDirty: true,
      };
    });
  },

  selectNode: (nodeId) => {
    set({ selectedNodeId: nodeId });
  },

  addNode: (type) => {
    const { nodes } = get();
    const id = createNodeId(type);
    const offset = (nodes.length % 5) * 40;

    const newNode: FlowNode = {
      id,
      type,
      position: { x: 240 + offset, y: 120 + offset },
      data: defaultNodeData(type, nodes),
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

  setLatestNodeStatuses: (latestNodeStatuses) => {
    set({ latestNodeStatuses });
  },

  setInspectedNodeId: (inspectedNodeId) => {
    set({ inspectedNodeId });
  },

  hydrateToolTestResults: () => {
    if (get().toolTestHydrated || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem("songi:tool-test-results");
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const clean: Record<string, "passed" | "failed"> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (v === "passed" || v === "failed") clean[k] = v;
        }
        set({ toolTestResults: clean, toolTestHydrated: true });
        return;
      }
    } catch {
      // ignore invalid storage
    }
    set({ toolTestHydrated: true });
  },

  setToolTestResult: (provider, modelId, status) => {
    const key = modelToolTestKey(provider, modelId);
    set((state) => {
      const next = { ...state.toolTestResults, [key]: status };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            "songi:tool-test-results",
            JSON.stringify(next)
          );
        } catch {
          // ignore storage quota errors
        }
      }
      return { toolTestResults: next };
    });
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
