"use client";

import { useMemo } from "react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { validateExpressionTemplate } from "@/modules/workflows/lib/expressions";

export function ExpressionErrorNote({ value }: { value: string }) {
  const result = useMemo(() => validateExpressionTemplate(value), [value]);
  if (result.valid) return null;

  return (
    <div className="flex items-start gap-1.5 rounded-control border-2 border-ink-dark bg-destructive px-2.5 py-1.5 text-[11px] font-bold text-foreground">
      <AppIcon icon={AlertCircleIcon} className="mt-0.5 size-3.5 shrink-0" />
      <span>{result.errors[0]}</span>
    </div>
  );
}

export function VariablePicker({
  nodeId,
  onInsert,
}: {
  nodeId: string;
  onInsert: (snippet: string) => void;
}) {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);

  const upstreamNodes = useMemo(() => {
    const visited = new Set<string>();
    const queue = [nodeId];
    const result: Array<{ id: string; label: string }> = [];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      for (const edge of edges) {
        if (edge.target === current && !visited.has(edge.source)) {
          visited.add(edge.source);
          const srcNode = nodes.find((n) => n.id === edge.source);
          if (srcNode && srcNode.type !== "start" && srcNode.type !== "trigger") {
            const label =
              typeof srcNode.data.label === "string"
                ? srcNode.data.label
                : srcNode.id;
            result.push({ id: srcNode.id, label });
          }
          queue.push(edge.source);
        }
      }
    }
    return result;
  }, [edges, nodeId, nodes]);

  const vars: Array<{ label: string; expr: string }> = [
    { label: "input", expr: "{{ input }}" },
    { label: "lastOutput", expr: "{{ lastOutput }}" },
    { label: "trigger.payload", expr: "{{ trigger.payload }}" },
    { label: "error", expr: "{{ error }}" },
    ...upstreamNodes.map((n) => ({
      label: `outputs.${n.label}`,
      expr: `{{ outputs.${n.id} }}`,
    })),
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
        Insert:
      </span>
      {vars.map((v) => (
        <button
          key={v.expr}
          type="button"
          onClick={() => onInsert(v.expr)}
          className="cursor-pointer rounded-full border-2 border-outline bg-card px-2 py-0.5 font-mono text-[10px] font-bold text-foreground transition-colors hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <Badge variant="outline" className="border-0 bg-transparent p-0 text-[10px]">
            {v.label}
          </Badge>
        </button>
      ))}
    </div>
  );
}
