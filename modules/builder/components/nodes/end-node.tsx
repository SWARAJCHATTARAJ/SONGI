"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { cn } from "@/lib/utils";
import type { FlowNode } from "@/modules/builder/lib/serialize";

export function EndNode({ data, selected }: NodeProps<FlowNode>) {
  const label = typeof data.label === "string" ? data.label : "End";

  return (
    <div
      className={cn(
        "flex min-w-36 items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-card-foreground shadow-sm transition-all",
        selected ? "border-primary ring-2 ring-primary/25" : "border-border"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3! border-2! border-background! bg-primary!"
      />
      <div className="flex size-7 items-center justify-center rounded-lg bg-muted text-foreground">
        <AppIcon icon={CheckmarkCircle02Icon} className="size-3.5" />
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Output
        </span>
        <span className="text-sm font-medium">{label}</span>
      </div>
    </div>
  );
}
