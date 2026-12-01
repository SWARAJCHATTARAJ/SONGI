"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  BookOpen01Icon,
  Globe02Icon,
  Mail01Icon,
  Message01Icon,
  Table01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import {
  emailNodeDataSchema,
  httpRequestNodeDataSchema,
  knowledgeNodeDataSchema,
  sheetsNodeDataSchema,
  slackNodeDataSchema,
} from "@/modules/workflows/lib/schema";
import { NodeShell } from "./node-shell";
import { NodeStatusChip } from "./node-status-chip";

function ActionNodeShell({
  id,
  selected,
  icon,
  title,
  subtitle,
  badgeText,
  accentClass,
}: {
  id: string;
  selected?: boolean;
  icon: IconSvgElement;
  title: string;
  subtitle: string;
  badgeText: string;
  accentClass: string;
}) {
  const activeNodeId = useCanvasStore((s) => s.activeNodeId);
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  return (
    <NodeShell
      selected={selected}
      running={isRunActive && activeNodeId === id}
      className="min-w-52 bg-panel p-3.5 text-foreground"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="size-3.5! border-2! border-ink-dark! bg-lemon!"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex size-8 shrink-0 items-center justify-center rounded-control border-2 border-outline text-ink-dark ${accentClass}`}
          >
            <AppIcon icon={icon} className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold tracking-tight">
              {title}
            </p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {subtitle}
            </p>
          </div>
        </div>
        <NodeStatusChip nodeId={id} />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        <Badge variant="outline" className="-rotate-2 font-mono text-[10px]">
          {badgeText}
        </Badge>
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

export function KnowledgeNode({ id, data, selected }: NodeProps<FlowNode>) {
  const parsed = knowledgeNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : knowledgeNodeDataSchema.parse({});
  return (
    <ActionNodeShell
      id={id}
      selected={selected}
      icon={BookOpen01Icon}
      title={nodeData.label}
      subtitle="knowledge rag"
      badgeText={`top ${nodeData.topK}`}
      accentClass="bg-lemon"
    />
  );
}

export function SlackNode({ id, data, selected }: NodeProps<FlowNode>) {
  const parsed = slackNodeDataSchema.safeParse(data);
  const nodeData = parsed.success ? parsed.data : slackNodeDataSchema.parse({});
  return (
    <ActionNodeShell
      id={id}
      selected={selected}
      icon={Message01Icon}
      title={nodeData.label}
      subtitle="slack"
      badgeText={nodeData.channel || "message"}
      accentClass="bg-tangerine"
    />
  );
}

export function EmailNode({ id, data, selected }: NodeProps<FlowNode>) {
  const parsed = emailNodeDataSchema.safeParse(data);
  const nodeData = parsed.success ? parsed.data : emailNodeDataSchema.parse({});
  return (
    <ActionNodeShell
      id={id}
      selected={selected}
      icon={Mail01Icon}
      title={nodeData.label}
      subtitle="email smtp"
      badgeText={`${nodeData.allowedRecipients.length} allow rules`}
      accentClass="bg-cream"
    />
  );
}

export function SheetsNode({ id, data, selected }: NodeProps<FlowNode>) {
  const parsed = sheetsNodeDataSchema.safeParse(data);
  const nodeData = parsed.success ? parsed.data : sheetsNodeDataSchema.parse({});
  return (
    <ActionNodeShell
      id={id}
      selected={selected}
      icon={Table01Icon}
      title={nodeData.label}
      subtitle="google sheets"
      badgeText={nodeData.range || "append"}
      accentClass="bg-mint"
    />
  );
}

export function HttpRequestNode({ id, data, selected }: NodeProps<FlowNode>) {
  const parsed = httpRequestNodeDataSchema.safeParse(data);
  const nodeData = parsed.success
    ? parsed.data
    : httpRequestNodeDataSchema.parse({});
  return (
    <ActionNodeShell
      id={id}
      selected={selected}
      icon={Globe02Icon}
      title={nodeData.label}
      subtitle="http request"
      badgeText={nodeData.method}
      accentClass="bg-mint"
    />
  );
}
