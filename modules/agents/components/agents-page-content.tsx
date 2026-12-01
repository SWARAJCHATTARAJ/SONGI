"use client";

import Link from "next/link";
import { Add01Icon, BotIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { AgentCard } from "@/modules/agents/components/agent-card";
import { useAgents } from "@/modules/agents/hooks/use-agents";

export function AgentsPageContent() {
  const { data: agents, isLoading, error } = useAgents();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your Agents</h1>
          <p className="text-sm text-muted-foreground">
            Build visual LangGraph workflows and test them with tools.
          </p>
        </div>

        <Link
          href="/agents/new"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          <AppIcon icon={Add01Icon} className="size-4" />
          New Agent
        </Link>
      </div>

      {isLoading ? (
        <div className="flex min-h-48 items-center justify-center">
          <Spinner className="size-6" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : "Failed to load agents."}
        </div>
      ) : !agents || agents.length === 0 ? (
        <Empty className="border border-dashed border-border py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AppIcon icon={BotIcon} className="size-5" />
            </EmptyMedia>
            <EmptyTitle>No agents yet</EmptyTitle>
            <EmptyDescription>
              Create your first AI agent from a template or start from scratch.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/agents/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85"
            >
              <AppIcon icon={Add01Icon} className="size-4" />
              Create Agent
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  );
}
