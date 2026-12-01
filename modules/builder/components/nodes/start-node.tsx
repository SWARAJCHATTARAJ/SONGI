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
        "flex min-w-36 items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-card-foreground shadow-sm transition-all",
        selected ? "border-primary ring-2 ring-primary/25" : "border-border"
      )}
    >
      <div className="flex size-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
        <AppIcon icon={PlayIcon} className="size-3.5" />
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Entry
        </span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="size-3! border-2! border-background! bg-primary!"
      />
    </div>
  );
}
