"use client";

import { AppIcon } from "@/components/app-icon";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getToolIcon } from "@/lib/icon-map";
import { cn } from "@/lib/utils";
import { useToolAvailability } from "@/modules/builder/hooks/use-models";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import { TOOLS_CATALOG } from "@/modules/builder/lib/tools-catalog";
import type { AgentToolRef } from "@/modules/workflows/lib/schema";

export function ToolPicker({
  tools,
  onChange,
}: {
  tools: AgentToolRef[];
  onChange: (nextTools: AgentToolRef[]) => void;
}) {
  const availabilityQuery = useToolAvailability();
  const availability = availabilityQuery.data;
  const enabledIds = new Set(tools.map((t) => t.toolId));

  function isToolDisabled(toolId: string): boolean {
    if (toolId === "aria_research") {
      return !availability?.aria_research;
    }
    if (toolId === "prosno_code_search") {
      return !availability?.prosno_code_search;
    }
    return false;
  }

  function toggleTool(toolId: string, checked: boolean) {
    if (checked && isToolDisabled(toolId)) return;
    if (checked) {
      if (enabledIds.has(toolId)) return;
      const config =
        toolId === "custom_http" ? defaultCustomToolConfig() : {};
      onChange([...tools, { toolId, config }]);
    } else {
      onChange(tools.filter((t) => t.toolId !== toolId));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {TOOLS_CATALOG.map((item) => {
        const checked = enabledIds.has(item.id);
        const disabled = isToolDisabled(item.id);

        const row = (
          <label
            key={item.id}
            className={cn(
              "flex items-start gap-2.5 rounded-control border-2 border-outline bg-card p-2.5 transition-colors",
              disabled
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer hover:bg-muted"
            )}
          >
            <Checkbox
              checked={checked}
              disabled={disabled}
              onCheckedChange={(value) => toggleTool(item.id, Boolean(value))}
              className="mt-0.5"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <AppIcon
                  icon={getToolIcon(item.id)}
                  className="size-3.5 text-foreground"
                />
                <span className="font-mono text-xs font-medium">{item.name}</span>
                {disabled && (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                    unconfigured
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-snug text-muted-foreground">
                {item.description}
              </span>
            </div>
          </label>
        );

        if (disabled && item.requiresEnvHint) {
          return (
            <Tooltip key={item.id}>
              <TooltipTrigger render={<div className="w-full" />}>
                {row}
              </TooltipTrigger>
              <TooltipContent side="left">
                {item.requiresEnvHint}
              </TooltipContent>
            </Tooltip>
          );
        }

        return row;
      })}
    </div>
  );
}
