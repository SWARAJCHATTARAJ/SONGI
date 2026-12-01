"use client";

import "@xyflow/react/dist/style.css";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import { useTheme } from "next-themes";
import { AgentNode } from "@/modules/builder/components/nodes/agent-node";
import { EndNode } from "@/modules/builder/components/nodes/end-node";
import { StartNode } from "@/modules/builder/components/nodes/start-node";
import { SongiEdge } from "@/modules/builder/components/songi-edge";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

const nodeTypes: NodeTypes = {
  start: StartNode,
  agent: AgentNode,
  end: EndNode,
};

const edgeTypes: EdgeTypes = {
  songi: SongiEdge,
};

export function AgentCanvas() {
  const { resolvedTheme } = useTheme();
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const selectNode = useCanvasStore((s) => s.selectNode);

  return (
    <div className="dot-grid-bg h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={{ type: "songi" }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        forceColorMode={
          resolvedTheme === "light"
            ? "light"
            : "dark"
        }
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
        <MiniMap
          zoomable
          pannable
          nodeColor={(node) => {
            if (node.type === "start") return "var(--lemon)";
            if (node.type === "end") return "var(--mint)";
            return "var(--tangerine)";
          }}
          maskColor="color-mix(in srgb, var(--background) 75%, transparent)"
        />
      </ReactFlow>
    </div>
  );
}
