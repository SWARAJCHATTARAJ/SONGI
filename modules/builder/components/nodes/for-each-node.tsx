"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { RepeatIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { forEachNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";
import { NodeStatusChip } from "./node-status-chip";

export function ForEachNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = forEachNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : forEachNodeDataSchema.parse({});

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="w-56 bg-panel p-3.5 text-foreground"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-lemon!"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-control border-2 border-outline bg-lemon text-ink-dark">
            <AppIcon icon={RepeatIcon} className="size-4" />
          </div>
          <div>
            <p className="font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
            <p className="font-mono text-[10px] text-muted-foreground">
              for each list
            </p>
          </div>
        </div>
        <NodeStatusChip nodeId={id} />
      </div>

      <div className="mt-2 flex gap-1">
        <Badge variant="lemon" className="-rotate-2 text-[10px]">
          cap {nodeData.maxItems}
        </Badge>
      </div>

      <div className="mt-2.5 flex flex-col gap-1.5">
        <div className="relative flex items-center justify-between rounded-control border-2 border-outline bg-card px-2.5 py-1 font-mono text-[11px]">
          <span>item (loop)</span>
          <Handle
            id="item"
            type="source"
            position={Position.Right}
            className="size-3! border-2! border-ink-dark! bg-tangerine!"
            style={{ right: -9, top: "50%" }}
          />
        </div>
        <div className="relative flex items-center justify-between rounded-control border-2 border-outline bg-card px-2.5 py-1 font-mono text-[11px]">
          <span>done (exit)</span>
          <Handle
            id="done"
            type="source"
            position={Position.Right}
            className="size-3! border-2! border-ink-dark! bg-mint!"
            style={{ right: -9, top: "50%" }}
          />
        </div>
      </div>
    </NodeShell>
  );
}
