"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { BotIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PROVIDER_LABELS } from "@/modules/builder/lib/models";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { agentNodeDataSchema } from "@/modules/workflows/lib/schema";

export function AgentNode({ data, selected }: NodeProps<FlowNode>) {
  const parsed = agentNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : agentNodeDataSchema.parse({});

  return (
    <div
      className={cn(
        "w-64 rounded-xl border bg-card p-3.5 text-card-foreground shadow-sm transition-all",
        selected ? "border-primary ring-2 ring-primary/25" : "border-border"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3! border-2! border-background! bg-primary!"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <AppIcon icon={BotIcon} className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{nodeData.label}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {PROVIDER_LABELS[nodeData.provider]} · {nodeData.modelId}
            </p>
          </div>
        </div>
      </div>

      {nodeData.instructions && (
        <p className="mt-2.5 line-clamp-2 text-xs text-muted-foreground">
          {nodeData.instructions}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1">
        {nodeData.tools.length === 0 ? (
          <Badge variant="outline" className="text-[10px]">
            No tools
          </Badge>
        ) : (
          nodeData.tools.slice(0, 4).map((t, index) => (
            <Badge
              key={`${t.toolId}-${index}`}
              variant="secondary"
              className="text-[10px]"
            >
              {t.toolId === "custom_http" && typeof t.config?.name === "string"
                ? t.config.name
                : t.toolId}
            </Badge>
          ))
        )}
        {nodeData.tools.length > 4 && (
          <Badge variant="outline" className="text-[10px]">
            +{nodeData.tools.length - 4}
          </Badge>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="size-3! border-2! border-background! bg-primary!"
      />
    </div>
  );
}
