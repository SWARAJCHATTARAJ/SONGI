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
        "flex min-w-38 items-center gap-2.5 rounded-card border-2 border-outline bg-mint px-4 py-3 text-ink-dark shadow-hard transition-transform",
        selected && "outline-[3px] outline-lemon outline-offset-[3px]"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
      <div className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark">
        <AppIcon icon={CheckmarkCircle02Icon} className="size-4" />
      </div>
      <div className="flex flex-col">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-dark">
          Output
        </span>
        <span className="font-heading text-sm font-extrabold tracking-tight">
          {label}
        </span>
      </div>
    </div>
  );
}
