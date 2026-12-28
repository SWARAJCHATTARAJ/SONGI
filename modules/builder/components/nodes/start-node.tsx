"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { PlayIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { cn } from "@/lib/utils";
import type { FlowNode } from "@/modules/builder/lib/serialize";

export function StartNode({ data, selected }: NodeProps<FlowNode>) {
  const label = typeof data.label === "string" ? data.label : "Start";

  return (
    <div
      className={cn(
        "flex min-w-38 items-center gap-2.5 rounded-card border-2 border-outline bg-lemon px-4 py-3 text-ink-dark shadow-hard transition-transform",
        selected && "outline-[3px] outline-lemon outline-offset-[3px]"
      )}
    >
      <div className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark">
        <AppIcon icon={PlayIcon} className="size-4" />
      </div>
      <div className="flex flex-col">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-dark">
          Entry
        </span>
        <span className="font-heading text-sm font-extrabold tracking-tight">
          {label}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
    </div>
  );
}
