"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { GitMergeIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { mergeNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";

export function MergeNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = mergeNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : mergeNodeDataSchema.parse({});

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="min-w-48 bg-mint p-3.5 text-ink-dark"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark">
            <AppIcon icon={GitMergeIcon} className="size-4" />
          </div>
          <div>
            <p className="font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
            <p className="font-mono text-[10px]">merge · fan-in</p>
          </div>
        </div>
        <Badge variant="cream" className="border-ink-dark text-[10px] text-ink-dark">
          {nodeData.mode}
        </Badge>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
    </NodeShell>
  );
}
