"use client";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { AgentTemplate } from "@/modules/agents/lib/templates";

export function TemplateCard({
  template,
  selected,
  onSelect,
}: {
  template: AgentTemplate;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="text-left focus:outline-none"
    >
      <Card
        className={cn(
          "h-full transition-all hover:border-primary/60",
          selected && "border-primary ring-2 ring-primary/20"
        )}
      >
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{template.icon}</span>
            <div>
              <CardTitle className="text-sm">{template.name}</CardTitle>
              <CardDescription className="text-xs">
                {template.description}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-1">
            {template.definition.tools.map((t) => (
              <Badge key={t.toolId} variant="secondary" className="text-[10px]">
                {t.toolId}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </button>
  );
}
