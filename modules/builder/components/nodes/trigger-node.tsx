"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Clock01Icon, FlashIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { triggerNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";
import { NodeStatusChip } from "./node-status-chip";

export function TriggerNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const parsed = triggerNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : triggerNodeDataSchema.parse({});

  const isSchedule = nodeData.triggerType === "schedule";

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="min-w-52 bg-lemon p-3.5 text-ink-dark"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark">
            <AppIcon
              icon={isSchedule ? Clock01Icon : FlashIcon}
              className="size-4"
            />
          </div>
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-dark">
              {isSchedule ? "Schedule" : "Webhook"}
            </span>
            <p className="truncate font-heading text-sm font-extrabold tracking-tight">
              {nodeData.label}
            </p>
          </div>
        </div>
        <NodeStatusChip nodeId={id} />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge
          variant="cream"
          className="-rotate-2 border-ink-dark font-mono text-[10px] text-ink-dark"
        >
          {isSchedule ? nodeData.cronExpression : "POST JSON"}
        </Badge>
        {!nodeData.enabled && (
          <Badge variant="outline" className="border-ink-dark text-[10px] text-ink-dark">
            paused
          </Badge>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
    </NodeShell>
  );
}
