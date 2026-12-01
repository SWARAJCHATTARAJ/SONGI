"use client";

import { AppIcon } from "@/components/app-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { getToolIcon } from "@/lib/icon-map";
import { TOOLS_CATALOG } from "@/modules/builder/lib/tools-catalog";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import type { AgentToolRef } from "@/modules/workflows/lib/schema";

export function ToolPicker({
  tools,
  onChange,
}: {
  tools: AgentToolRef[];
  onChange: (nextTools: AgentToolRef[]) => void;
}) {
  const enabledIds = new Set(tools.map((t) => t.toolId));

  function toggleTool(toolId: string, checked: boolean) {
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
        return (
          <label
            key={item.id}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border/80 bg-background/60 p-2.5 transition-colors hover:bg-muted/50"
          >
            <Checkbox
              checked={checked}
              onCheckedChange={(value) => toggleTool(item.id, Boolean(value))}
              className="mt-0.5"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <AppIcon
                  icon={getToolIcon(item.id)}
                  className="size-3.5 text-muted-foreground"
                />
                <span className="text-xs font-medium">{item.name}</span>
              </div>
              <span className="text-[11px] leading-snug text-muted-foreground">
                {item.description}
              </span>
            </div>
          </label>
        );
      })}
    </div>
  );
}
