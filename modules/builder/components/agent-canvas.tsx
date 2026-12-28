"use client";

import "@xyflow/react/dist/style.css";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Connection,
  type EdgeTypes,
  type IsValidConnection,
  type NodeTypes,
  type ReactFlowInstance,
} from "@xyflow/react";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef } from "react";
import { useMounted } from "@/hooks/use-mounted";
import {
  EmailNode,
  HttpRequestNode,
  KnowledgeNode,
  SheetsNode,
  SlackNode,
} from "@/modules/builder/components/nodes/action-node";
import { AgentNode } from "@/modules/builder/components/nodes/agent-node";
import { ApprovalNode } from "@/modules/builder/components/nodes/approval-node";
import { EndNode } from "@/modules/builder/components/nodes/end-node";
import { ForEachNode } from "@/modules/builder/components/nodes/for-each-node";
import { LoopNode } from "@/modules/builder/components/nodes/loop-node";
import { MergeNode } from "@/modules/builder/components/nodes/merge-node";
import { RouterNode } from "@/modules/builder/components/nodes/router-node";
import { StartNode } from "@/modules/builder/components/nodes/start-node";
import { SupervisorNode } from "@/modules/builder/components/nodes/supervisor-node";
import { ToolNode } from "@/modules/builder/components/nodes/tool-node";
import { TriggerNode } from "@/modules/builder/components/nodes/trigger-node";
import { SongiEdge } from "@/modules/builder/components/songi-edge";
import { CanvasToolbar } from "@/modules/builder/components/canvas-toolbar";
import type { FlowEdge, FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

const nodeTypes: NodeTypes = {
  start: StartNode,
  trigger: TriggerNode,
  agent: AgentNode,
  end: EndNode,
  router: RouterNode,
  supervisor: SupervisorNode,
  merge: MergeNode,
  loop: LoopNode,
  tool: ToolNode,
  approval: ApprovalNode,
  knowledge: KnowledgeNode,
  slack: SlackNode,
  email: EmailNode,
  sheets: SheetsNode,
  http_request: HttpRequestNode,
  for_each: ForEachNode,
};

const edgeTypes: EdgeTypes = {
  songi: SongiEdge,
};

export function AgentCanvas() {
  const { resolvedTheme } = useTheme();
  const mounted = useMounted();
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const selectNode = useCanvasStore((s) => s.selectNode);

  const layoutVersion = useCanvasStore((s) => s.layoutVersion);
  const flowRef = useRef<ReactFlowInstance<FlowNode, FlowEdge> | null>(null);

  useEffect(() => {
    if (layoutVersion === 0) return;
    // Wait one frame so React Flow has the new positions.
    const frame = requestAnimationFrame(() => {
      void flowRef.current?.fitView({ duration: 300 });
    });
    return () => cancelAnimationFrame(frame);
  }, [layoutVersion]);

  const isValidConnection = useCallback<IsValidConnection<FlowEdge>>(
    (edgeOrConnection) => {
      const conn = edgeOrConnection as Connection;
      if (!conn.source || !conn.target) return false;
      if (conn.source === conn.target) return false;

      const sourceNode = nodes.find((n) => n.id === conn.source);
      const targetNode = nodes.find((n) => n.id === conn.target);
      if (!sourceNode || !targetNode) return false;

      if (
        sourceNode.type === "end" ||
        targetNode.type === "start" ||
        targetNode.type === "trigger"
      ) {
        return false;
      }

      if (sourceNode.type === "supervisor") {
        if (conn.sourceHandle === "worker" && targetNode.type !== "agent") {
          return false;
        }
        if (conn.sourceHandle === "done" && targetNode.type === "agent") {
          const alreadyWorker = edges.some(
            (e) =>
              e.source === sourceNode.id &&
              e.sourceHandle === "worker" &&
              e.target === targetNode.id
          );
          if (alreadyWorker) return false;
        }
      }

      // Single-target branching handles (each router branch, loop body/done, approval branches, supervisor done, error branch)
      const isSingleTargetBranchHandle =
        conn.sourceHandle === "error" ||
        sourceNode.type === "router" ||
        sourceNode.type === "loop" ||
        sourceNode.type === "for_each" ||
        sourceNode.type === "approval" ||
        (sourceNode.type === "supervisor" && conn.sourceHandle === "done");

      if (isSingleTargetBranchHandle && conn.sourceHandle) {
        const handleAlreadyUsed = edges.some(
          (e) =>
            e.source === conn.source && e.sourceHandle === conn.sourceHandle
        );
        if (handleAlreadyUsed) return false;
      }

      const duplicate = edges.some(
        (e) =>
          e.source === conn.source &&
          (e.sourceHandle ?? null) === (conn.sourceHandle ?? null) &&
          e.target === conn.target &&
          (e.targetHandle ?? null) === (conn.targetHandle ?? null)
      );
      return !duplicate;
    },
    [nodes, edges]
  );

  return (
    <div className="dot-grid-bg h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={{ type: "songi" }}
        isValidConnection={isValidConnection}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        forceColorMode={mounted && resolvedTheme === "light" ? "light" : "dark"}
        onInit={(instance) => {
          flowRef.current = instance;
        }}
        fitView
        deleteKeyCode={["Backspace", "Delete"]}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.5}
          color="var(--dot-grid)"
        />
        <Controls />
        <CanvasToolbar />
        <MiniMap
          zoomable
          pannable
          nodeColor={(node) => {
            if (
              node.type === "start" ||
              node.type === "trigger" ||
              node.type === "supervisor"
            ) {
              return "var(--lemon)";
            }
            if (node.type === "end" || node.type === "merge") {
              return "var(--mint)";
            }
            if (node.type === "approval") {
              return "var(--cream)";
            }
            return "var(--tangerine)";
          }}
          maskColor="color-mix(in srgb, var(--background) 75%, transparent)"
        />
      </ReactFlow>
    </div>
  );
}
