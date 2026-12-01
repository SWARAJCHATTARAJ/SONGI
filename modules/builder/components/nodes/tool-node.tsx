"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { getToolIcon } from "@/lib/icon-map";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { toolNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";
import { NodeStatusChip } from "./node-status-chip";

export function ToolNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = toolNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : toolNodeDataSchema.parse({});

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="min-w-52 bg-panel p-3.5 text-foreground"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-mint!"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-control border-2 border-outline bg-mint text-ink-dark">
            <AppIcon icon={getToolIcon(nodeData.toolId)} className="size-4" />
          </div>
          <div>
            <p className="font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
            <p className="font-mono text-[10px] text-muted-foreground">
              standalone tool
            </p>
          </div>
        </div>
        <NodeStatusChip nodeId={id} />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1">
        <Badge variant="mint" className="-rotate-2 text-[10px]">
          {nodeData.toolId}
        </Badge>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="size-3.5! border-2! border-ink-dark! bg-mint!"
      />
      <Handle
        id="error"
        type="source"
        position={Position.Bottom}
        title="On error branch"
        className="size-3! border-2! border-ink-dark! bg-destructive!"
      />
    </NodeShell>
  );
}
