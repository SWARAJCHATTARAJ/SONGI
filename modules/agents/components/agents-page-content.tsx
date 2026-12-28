"use client";

import Link from "next/link";
import { useState } from "react";
import { Add01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { AgentFace } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { AgentCard } from "@/modules/agents/components/agent-card";
import { WorkspaceStats } from "@/modules/agents/components/workspace-stats";
import { useAgents, useImportAgent } from "@/modules/agents/hooks/use-agents";
import {
  previewImportedAgentJson,
  type ImportPreviewResult,
} from "@/modules/agents/lib/export-import";

function AgentsGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex flex-col gap-4 rounded-card border-[3px] border-outline bg-panel p-5 shadow-hard"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="flex justify-end pt-2">
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AgentsPageContent() {
  const { data: agents, isLoading, error } = useAgents();
  const importAgent = useImportAgent();
  const [importPreview, setImportPreview] = useState<ImportPreviewResult | null>(
    null
  );

  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visibleAgents = (agents ?? []).filter((agent) =>
    `${agent.name} ${agent.description}`.toLowerCase().includes(query)
  );

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.add({
        title: "Export file too large",
        description: "Maximum import JSON size is 1 MB.",
        type: "error",
      });
      return;
    }
    const text = await file.text();
    setImportPreview(previewImportedAgentJson(text));
  }

  async function handleConfirmImport() {
    if (!importPreview || !importPreview.valid) return;
    try {
      const created = await importAgent.mutateAsync(importPreview.payload);
      setImportPreview(null);
      toast.add({
        title: "Agent imported",
        description: `Created "${created.name}". Re-attach credentials if needed.`,
        type: "success",
      });
    } catch (err) {
      toast.add({
        title: "Import failed",
        description: err instanceof Error ? err.message : "Could not import.",
        type: "error",
      });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Your agents
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build visual workflows, attach tools, and chat with your agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label
            className={cn(
              buttonVariants({ variant: "outline" }),
              "cursor-pointer focus-within:ring-[3px] focus-within:ring-ring"
            )}
          >
            <AppIcon icon={Upload01Icon} className="size-4" />
            Import JSON
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                e.target.value = "";
                void handleFileSelect(file);
              }}
            />
          </label>

          <Link
            href="/agents/new"
            className={buttonVariants()}
          >
            <AppIcon icon={Add01Icon} className="size-4" />
            New agent
          </Link>
        </div>
      </div>

      {isLoading ? (
        <AgentsGridSkeleton />
      ) : error ? (
        <div className="rounded-card border-2 border-outline bg-destructive p-4 text-sm font-medium text-ink-dark shadow-hard-sm">
          {error instanceof Error ? error.message : "Could not load agents."}
        </div>
      ) : !agents || agents.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <AgentFace state="sleepy" tone="lemon" size={76} label="Sleepy face" />
            <EmptyTitle className="mt-2 text-xl font-extrabold">
              Make your first agent
            </EmptyTitle>
            <EmptyDescription>
              Pick a starter template or wire up a fresh workflow from scratch.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/agents/new"
              className={buttonVariants()}
            >
              <AppIcon icon={Add01Icon} className="size-4" />
              Make your first agent
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <WorkspaceStats agents={agents.length} />
          <Input
            type="search"
            aria-label="Search agents"
            placeholder="Search agents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />
          {visibleAgents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No agents match “{search}”.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleAgents.map((agent) => (
                <AgentCard key={agent.id} agent={agent} />
              ))}
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(importPreview)}
        onOpenChange={(open) => {
          if (!open) setImportPreview(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import workflow preview</DialogTitle>
          </DialogHeader>
          {importPreview &&
            (importPreview.valid ? (
              <div className="flex flex-col gap-3 text-xs">
                <div className="rounded-control border-2 border-outline bg-background p-3">
                  <p className="text-sm font-extrabold">
                    {importPreview.payload.name}
                  </p>
                  {importPreview.payload.description && (
                    <p className="mt-1 text-muted-foreground">
                      {importPreview.payload.description}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="lemon" className="text-[10px]">
                      v{importPreview.payload.version} export
                    </Badge>
                    <Badge variant="mint" className="text-[10px]">
                      {importPreview.nodeCount} nodes
                    </Badge>
                    {importPreview.strippedCredentials > 0 && (
                      <Badge variant="outline" className="text-[10px]">
                        {importPreview.strippedCredentials} credentials stripped
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="text-muted-foreground">
                  If an agent with this name already exists, Songi will
                  automatically add an (Imported) suffix.
                </p>
              </div>
            ) : (
              <div className="rounded-control border-2 border-outline bg-destructive/20 p-3 text-xs font-bold">
                {importPreview.error}
              </div>
            ))}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportPreview(null)}
            >
              Cancel
            </Button>
            {importPreview?.valid && (
              <Button
                type="button"
                disabled={importAgent.isPending}
                onClick={() => void handleConfirmImport()}
              >
                {importAgent.isPending ? <Spinner className="size-4" /> : null}
                Save imported agent
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
