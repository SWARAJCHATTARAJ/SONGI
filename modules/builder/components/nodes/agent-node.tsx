"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AgentFace } from "@/components/agent-face";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PROVIDER_LABELS } from "@/modules/builder/lib/models";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { agentNodeDataSchema } from "@/modules/workflows/lib/schema";

export function AgentNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);
  const runFaceState = useCanvasStore((s) => s.runFaceState);

  const parsed = agentNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : agentNodeDataSchema.parse({});

  const isRunningThis = isRunActive && (activeNodeId === id || activeNodeId === null);
  const faceState = isRunningThis
    ? "thinking"
    : runFaceState === "done" || runFaceState === "error"
      ? runFaceState
      : "idle";

  return (
    <div
      className={cn(
        "w-68 rounded-card border-2 border-outline bg-tangerine p-3.5 text-ink-dark shadow-hard transition-transform",
        selected && "outline-[3px] outline-lemon outline-offset-[3px]",
        isRunningThis && "ring-[3px] ring-cream"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-ink-dark bg-cream p-0.5">
            <AgentFace tone="cream" state={faceState} size={30} />
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold tracking-tight text-ink-dark">
              {nodeData.label}
            </p>
            <p className="truncate font-mono text-[11px] font-medium text-ink-dark">
              {PROVIDER_LABELS[nodeData.provider]} · {nodeData.modelId}
            </p>
          </div>
        </div>
      </div>

      {nodeData.instructions && (
        <p className="mt-2.5 line-clamp-2 rounded-control border-2 border-ink-dark bg-cream/90 px-2.5 py-1.5 text-xs font-medium text-ink-dark">
          {nodeData.instructions}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {nodeData.tools.length === 0 ? (
          <Badge
            variant="cream"
            className="border-ink-dark text-[10px] text-ink-dark"
          >
            no tools
          </Badge>
        ) : (
          nodeData.tools.slice(0, 4).map((t, index) => (
            <Badge
              key={`${t.toolId}-${index}`}
              variant="cream"
              className={cn(
                "border-ink-dark text-[10px] text-ink-dark",
                index % 2 === 0 ? "-rotate-3" : "rotate-2"
              )}
            >
              {t.toolId === "custom_http" && typeof t.config?.name === "string"
                ? t.config.name
                : t.toolId}
            </Badge>
          ))
        )}
        {nodeData.tools.length > 4 && (
          <Badge
            variant="lemon"
            className="rotate-2 border-ink-dark text-[10px] text-ink-dark"
          >
            +{nodeData.tools.length - 4}
          </Badge>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="size-3.5! border-2! border-ink-dark! bg-cream!"
      />
    </div>
  );
}
