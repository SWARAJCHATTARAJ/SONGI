"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircleIcon,
  ArrowLeft01Icon,
  CheckmarkCircle02Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  useAgent,
  useAgentRuns,
  useRerunWorkflow,
} from "@/modules/agents/hooks/use-agents";

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "running", label: "Running" },
];

const TRIGGER_FILTERS = [
  { value: "all", label: "All triggers" },
  { value: "chat", label: "Chat" },
  { value: "webhook", label: "Webhook" },
  { value: "schedule", label: "Schedule" },
];

export function RunsPageContent({ agentId }: { agentId: string }) {
  const mounted = useMounted();
  const agentQuery = useAgent(agentId);
  const runsQuery = useAgentRuns(agentId);
  const rerun = useRerunWorkflow(agentId);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [triggerFilter, setTriggerFilter] = useState<string>("all");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [expandedNodeRunId, setExpandedNodeRunId] = useState<string | null>(
    null
  );

  const filteredRuns = useMemo(() => {
    const list = runsQuery.data ?? [];
    return list.filter((run) => {
      if (statusFilter !== "all" && run.status !== statusFilter) return false;
      if (triggerFilter !== "all" && run.triggerType !== triggerFilter) {
        return false;
      }
      return true;
    });
  }, [runsQuery.data, statusFilter, triggerFilter]);

  const activeRun =
    filteredRuns.find((r) => r.id === selectedRunId) ?? filteredRuns[0] ?? null;

  async function handleRerun(runId: string) {
    try {
      const res = await rerun.mutateAsync(runId);
      setSelectedRunId(res.runId);
      toast.add({
        title: "Re-run completed",
        description: "Recorded new execution.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Re-run failed",
        description:
          error instanceof Error ? error.message : "Could not re-run workflow.",
        type: "error",
      });
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/agents/${agentId}/builder`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
            aria-label="Back to builder"
          >
            <AppIcon icon={ArrowLeft01Icon} className="size-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight">
              Run history{agentQuery.data ? ` · ${agentQuery.data.name}` : ""}
            </h1>
            <p className="text-xs text-muted-foreground">
              Chat, webhook, and scheduled runs with per-node timelines.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={STATUS_FILTERS}
            value={statusFilter}
            onValueChange={(val) => {
              if (val) setStatusFilter(val);
            }}
          >
            <SelectTrigger size="sm" className="w-34 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={TRIGGER_FILTERS}
            value={triggerFilter}
            onValueChange={(val) => {
              if (val) setTriggerFilter(val);
            }}
          >
            <SelectTrigger size="sm" className="w-34 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRIGGER_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {runsQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : filteredRuns.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No matching runs recorded yet. Test in chat or fire a trigger.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
          <div className="flex flex-col gap-2.5">
            {filteredRuns.map((run) => {
              const isSelected = activeRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRunId(run.id)}
                  className={cn(
                    "cursor-pointer rounded-card border-2 border-outline bg-panel p-3.5 text-left shadow-hard-sm transition-transform hover:bg-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                    isSelected && "bg-card outline-[3px] outline-lemon"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          run.status === "failed"
                            ? "destructive"
                            : run.status === "cancelled"
                              ? "outline"
                              : run.status === "running"
                              ? "lemon"
                              : "mint"
                        }
                        className="text-[10px]"
                      >
                        {run.status}
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {run.triggerType}
                      </Badge>
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {run.tokens} tok
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 font-mono text-xs">
                    {run.input || "(empty input)"}
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                    {mounted ? new Date(run.startedAt).toLocaleString() : ""}
                  </p>
                </button>
              );
            })}
          </div>

          {activeRun && (
            <Card>
              <CardHeader className="border-b-2 border-outline pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg font-extrabold">
                      <span>Run {activeRun.id.slice(0, 8)}</span>
                      <Badge
                        variant={
                          activeRun.status === "failed"
                            ? "destructive"
                            : activeRun.status === "cancelled"
                              ? "outline"
                              : activeRun.status === "running"
                              ? "lemon"
                              : "mint"
                        }
                      >
                        {activeRun.status}
                      </Badge>
                    </CardTitle>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {activeRun.triggerType} ·{" "}
                      {mounted ? new Date(activeRun.startedAt).toLocaleString() : ""} ·{" "}
                      {activeRun.tokens} tokens
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={rerun.isPending || activeRun.status === "running"}
                    onClick={() => void handleRerun(activeRun.id)}
                  >
                    {rerun.isPending ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <AppIcon icon={RefreshIcon} className="size-3.5" />
                    )}
                    Re-run with same input
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-4 pt-4">
                {activeRun.error && (
                  <div className="rounded-control border-2 border-outline bg-destructive/20 p-3 font-mono text-xs">
                    <p className="mb-1 font-bold">Run error</p>
                    <p className="whitespace-pre-wrap break-words">
                      {activeRun.error}
                    </p>
                  </div>
                )}

                <div>
                  <p className="mb-1.5 text-xs font-extrabold">
                    Node timeline ({activeRun.nodeRuns.length})
                  </p>
                  <div className="flex flex-col gap-2">
                    {activeRun.nodeRuns.map((nr) => {
                      const isExpanded = expandedNodeRunId === nr.id;
                      const isFailed = nr.status === "failed";
                      return (
                        <div
                          key={nr.id}
                          className={cn(
                            "rounded-control border-2 border-outline bg-background",
                            isFailed && "border-destructive bg-destructive/10"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedNodeRunId(isExpanded ? null : nr.id)
                            }
                            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <AppIcon
                                icon={
                                  isFailed
                                    ? AlertCircleIcon
                                    : CheckmarkCircle02Icon
                                }
                                className={
                                  isFailed
                                    ? "size-4 shrink-0 text-destructive"
                                    : "size-4 shrink-0 text-mint"
                                }
                              />
                              <span className="truncate font-extrabold">
                                {nr.order}. {nr.nodeName}
                              </span>
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px]"
                              >
                                {nr.nodeType}
                              </Badge>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                              {nr.durationMs}ms · {nr.tokens} tok
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="flex flex-col gap-2 border-t-2 border-outline p-3 text-xs">
                              {nr.error && (
                                <pre className="rounded-control border-2 border-outline bg-destructive/20 p-2 font-mono text-[11px] whitespace-pre-wrap break-words">
                                  {nr.error}
                                </pre>
                              )}
                              <div>
                                <p className="mb-1 font-bold">Input</p>
                                <pre className="max-h-40 overflow-auto rounded-control border-2 border-outline bg-panel p-2 font-mono text-[11px] whitespace-pre-wrap break-words">
                                  {nr.input || "(empty)"}
                                </pre>
                              </div>
                              <div>
                                <p className="mb-1 font-bold">Output</p>
                                <pre className="max-h-48 overflow-auto rounded-control border-2 border-outline bg-panel p-2 font-mono text-[11px] whitespace-pre-wrap break-words">
                                  {nr.output || "(empty)"}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
