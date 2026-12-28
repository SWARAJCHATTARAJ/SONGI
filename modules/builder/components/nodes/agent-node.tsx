"use client";

import { useEffect } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { AgentFace } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useProviderModels } from "@/modules/builder/hooks/use-models";
import {
  isLegacyUnavailableModelId,
  modelToolTestKey,
  PROVIDER_LABELS,
} from "@/modules/builder/lib/models";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { agentNodeDataSchema } from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";
import { NodeStatusChip } from "./node-status-chip";

export function AgentNode({ id, data, selected }: NodeProps<FlowNode>) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);
  const runFaceState = useCanvasStore((s) => s.runFaceState);
  const toolTestResults = useCanvasStore((s) => s.toolTestResults);
  const hydrateToolTestResults = useCanvasStore(
    (s) => s.hydrateToolTestResults
  );

  useEffect(() => {
    hydrateToolTestResults();
  }, [hydrateToolTestResults]);

  const parsed = agentNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : agentNodeDataSchema.parse({});

  const modelsQuery = useProviderModels(
    nodeData.provider,
    nodeData.credentialId
  );

  const isRunningThis = isRunActive && activeNodeId === id;
  const faceState = isRunningThis
    ? "thinking"
    : runFaceState === "done" || runFaceState === "error"
      ? runFaceState
      : "idle";

  const toolTestStatus =
    toolTestResults[modelToolTestKey(nodeData.provider, nodeData.modelId)];
  const toolWarning = nodeData.tools.length > 0 && toolTestStatus !== "passed";

  const isUnavailableModel =
    nodeData.modelId !== "default" &&
    (isLegacyUnavailableModelId(nodeData.modelId) ||
      (modelsQuery.data?.source === "api" &&
        !modelsQuery.data.models.some((m) => m.id === nodeData.modelId)));

  return (
    <NodeShell
      selected={selected}
      running={isRunningThis}
      className="w-68 bg-tangerine p-3.5 text-ink-dark"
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
        <NodeStatusChip nodeId={id} />
      </div>

      {nodeData.instructions && (
        <p className="mt-2.5 line-clamp-2 rounded-control border-2 border-ink-dark bg-cream/90 px-2.5 py-1.5 text-xs font-medium text-ink-dark">
          {nodeData.instructions}
        </p>
      )}

      {isUnavailableModel && (
        <div className="mt-2 flex items-center gap-1.5 rounded-control border-2 border-ink-dark bg-lemon px-2 py-1 text-[10px] font-bold text-ink-dark">
          <AppIcon icon={AlertCircleIcon} className="size-3 shrink-0" />
          Model unavailable · using default
        </div>
      )}

      {toolWarning && (
        <div
          className={cn(
            "mt-2 flex items-center gap-1.5 rounded-control border-2 border-ink-dark px-2 py-1 text-[10px] font-bold text-ink-dark",
            toolTestStatus === "failed" ? "bg-lemon" : "border-dashed bg-cream/70"
          )}
        >
          <AppIcon icon={AlertCircleIcon} className="size-3 shrink-0" />
          {toolTestStatus === "failed"
            ? "Tool calling test failed"
            : "Tool calling not tested yet"}
        </div>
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
              className="border-ink-dark text-[10px] text-ink-dark"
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
            className="border-ink-dark text-[10px] text-ink-dark"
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
      <Handle
        id="error"
        type="source"
        position={Position.Bottom}
        title="On error branch"
        className="size-3! border-2! border-ink-dark! bg-destructive!"
      />
    </NodeShell>
  );
}
