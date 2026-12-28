"use client";

import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { cn } from "@/lib/utils";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

export function NodeStatusChip({ nodeId }: { nodeId: string }) {
  const entry = useCanvasStore((s) => s.latestNodeStatuses[nodeId]);
  const setInspectedNodeId = useCanvasStore((s) => s.setInspectedNodeId);

  if (!entry || entry.status === "cancelled") return null;

  const isFailed = entry.status === "failed";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setInspectedNodeId(nodeId);
      }}
      title={`Latest run: ${entry.status} (${entry.durationMs}ms) — click to inspect`}
      className={cn(
        "nodrag inline-flex items-center gap-1 rounded-full border-2 border-ink-dark px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-dark transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
        isFailed ? "bg-destructive text-foreground" : "bg-mint text-ink-dark"
      )}
    >
      <AppIcon
        icon={isFailed ? AlertCircleIcon : CheckmarkCircle02Icon}
        className="size-3 shrink-0"
      />
      <span>{isFailed ? "err" : `${entry.durationMs}ms`}</span>
    </button>
  );
}
