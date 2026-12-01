"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { UserGroupIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { PROVIDER_LABELS } from "@/modules/builder/lib/models";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { supervisorNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";

export function SupervisorNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = supervisorNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : supervisorNodeDataSchema.parse({});

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="w-64 bg-lemon p-3.5 text-ink-dark"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark">
            <AppIcon icon={UserGroupIcon} className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
            <p className="truncate font-mono text-[10px] font-medium">
              {PROVIDER_LABELS[nodeData.provider]} · {nodeData.modelId}
            </p>
          </div>
        </div>
        <Badge variant="cream" className="border-ink-dark text-[10px] text-ink-dark">
          {nodeData.maxSteps} steps
        </Badge>
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <div className="relative flex items-center justify-between rounded-control border-2 border-ink-dark bg-cream px-2.5 py-1 font-mono text-[11px] font-medium text-ink-dark">
          <span>workers</span>
          <span className="text-[10px]">tangerine</span>
          <Handle
            id="worker"
            type="source"
            position={Position.Right}
            className="size-3! border-2! border-ink-dark! bg-tangerine!"
            style={{ right: -9, top: "50%" }}
          />
        </div>
        <div className="relative flex items-center justify-between rounded-control border-2 border-ink-dark bg-cream px-2.5 py-1 font-mono text-[11px] font-medium text-ink-dark">
          <span>done</span>
          <span className="text-[10px]">mint</span>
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
