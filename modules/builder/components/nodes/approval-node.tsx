"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CheckmarkBadge01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { approvalNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";

export function ApprovalNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = approvalNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : approvalNodeDataSchema.parse({});

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="w-60 bg-cream p-3.5 text-ink-dark"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-lemon!"
      />

      <div className="flex items-center gap-2">
        <div className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-lemon text-ink-dark">
          <AppIcon icon={CheckmarkBadge01Icon} className="size-4" />
        </div>
        <div>
          <p className="font-heading text-sm font-extrabold tracking-tight">
            {nodeData.label}
          </p>
          <p className="font-mono text-[10px]">human checkpoint</p>
        </div>
      </div>

      <p className="mt-2 line-clamp-2 rounded-control border-2 border-ink-dark bg-panel px-2 py-1 text-[11px] font-medium text-foreground">
        {nodeData.prompt}
      </p>

      <div className="mt-3 flex flex-col gap-1.5">
        <div className="relative flex items-center justify-between rounded-control border-2 border-ink-dark bg-mint px-2.5 py-1 font-mono text-[11px] font-bold text-ink-dark">
          <span>approved</span>
          <Handle
            id="approved"
            type="source"
            position={Position.Right}
            className="size-3! border-2! border-ink-dark! bg-mint!"
            style={{ right: -9, top: "50%" }}
          />
        </div>
        <div className="relative flex items-center justify-between rounded-control border-2 border-ink-dark bg-destructive px-2.5 py-1 font-mono text-[11px] font-bold text-ink-dark">
          <span>rejected</span>
          <Handle
            id="rejected"
            type="source"
            position={Position.Right}
            className="size-3! border-2! border-ink-dark! bg-destructive!"
            style={{ right: -9, top: "50%" }}
          />
        </div>
      </div>
    </NodeShell>
  );
}
