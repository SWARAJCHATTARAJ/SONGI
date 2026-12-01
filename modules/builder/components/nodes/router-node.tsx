"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { GitBranchIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { routerNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";

export function RouterNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = routerNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : routerNodeDataSchema.parse({});

  const handles = [
    ...nodeData.routes.map((r) => ({ id: r.id, label: r.label })),
    { id: "default", label: "default" },
  ];

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="w-60 bg-panel p-3.5 text-foreground"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-lemon!"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-control border-2 border-outline bg-lemon text-ink-dark">
            <AppIcon icon={GitBranchIcon} className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
            <p className="font-mono text-[10px] text-muted-foreground">
              router · {nodeData.mode}
            </p>
          </div>
        </div>
        <Badge variant="lemon" className="-rotate-2 text-[10px]">
          max {nodeData.maxIterations}x
        </Badge>
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        {handles.map((h) => (
          <div
            key={h.id}
            className="relative flex items-center justify-between rounded-control border-2 border-outline bg-card px-2.5 py-1 font-mono text-[11px]"
          >
            <span className="truncate pr-2">{h.label}</span>
            <span className="text-[10px] text-muted-foreground">out</span>
            <Handle
              id={h.id}
              type="source"
              position={Position.Right}
              className="size-3! border-2! border-ink-dark! bg-lemon!"
              style={{ right: -9, top: "50%" }}
            />
          </div>
        ))}
      </div>
    </NodeShell>
  );
}
