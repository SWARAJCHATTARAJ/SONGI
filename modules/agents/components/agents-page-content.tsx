"use client";

import Link from "next/link";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { AgentFace } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentCard } from "@/modules/agents/components/agent-card";
import { useAgents } from "@/modules/agents/hooks/use-agents";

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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Your agents
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build visual workflows, attach tools, and chat with your crew.
          </p>
        </div>

        <Link
          href="/agents/new"
          className="inline-flex h-10 items-center gap-2 rounded-control border-2 border-outline bg-lemon px-4 text-sm font-extrabold text-ink-dark shadow-hard-sm transition-transform hover:bg-lemon/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
        >
          <AppIcon icon={Add01Icon} className="size-4" />
          New agent
        </Link>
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
              className="inline-flex h-10 items-center gap-2 rounded-control border-2 border-outline bg-lemon px-5 text-sm font-extrabold text-ink-dark shadow-hard-sm transition-transform hover:bg-lemon/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
            >
              <AppIcon icon={Add01Icon} className="size-4" />
              Make your first agent
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  );
}
