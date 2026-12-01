"use client";

import { AgentFace, getAgentTone } from "@/components/agent-face";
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
  const tone = getAgentTone(template.id);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="group rounded-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Card
        className={cn(
          "h-full border-2 border-outline transition-transform",
          selected
            ? "translate-x-[3px] translate-y-[3px] bg-lemon text-ink-dark shadow-none ring-[3px] ring-lemon ring-offset-2 ring-offset-background"
            : "bg-panel text-foreground shadow-hard group-hover:-translate-x-[2px] group-hover:-translate-y-[2px]"
        )}
      >
        <CardHeader className="pb-2">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink-dark bg-cream p-1">
              <AgentFace tone={tone} size={32} />
            </div>
            <div className="min-w-0">
              <CardTitle
                className={cn(
                  "text-sm font-extrabold",
                  selected ? "text-ink-dark" : "text-foreground"
                )}
              >
                {template.name}
              </CardTitle>
              <CardDescription
                className={cn(
                  "text-xs",
                  selected ? "text-ink-dark" : "text-muted-foreground"
                )}
              >
                {template.description}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-1.5">
            {template.definition.tools.map((t, index) => (
              <Badge
                key={t.toolId}
                variant="cream"
                className={cn(
                  "text-[10px]",
                  index % 2 === 0 ? "-rotate-2" : "rotate-2"
                )}
              >
                {t.toolId}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </button>
  );
}
