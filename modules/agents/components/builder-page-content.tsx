"use client";

import Link from "next/link";
import { AgentFace } from "@/components/agent-face";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgent } from "@/modules/agents/hooks/use-agents";
import { AgentBuilder } from "@/modules/builder/components/agent-builder";

export function BuilderPageContent({ agentId }: { agentId: string }) {
  const { data: agent, isLoading, error } = useAgent(agentId);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col gap-4 p-4">
        <Skeleton className="h-14 w-full" />
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
          <Skeleton className="h-full w-full rounded-card" />
          <Skeleton className="h-full w-full rounded-card" />
        </div>
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
        <AgentFace state="error" tone="tangerine" size={72} label="Error face" />
        <h2 className="text-xl font-extrabold">Agent not found</h2>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error
            ? error.message
            : "This agent does not exist or you do not have access to it."}
        </p>
        <Link
          href="/agents"
          className="inline-flex h-9 items-center justify-center rounded-control border-2 border-outline bg-lemon px-4 text-xs font-extrabold text-ink-dark shadow-hard-sm transition-transform active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
        >
          Back to agents
        </Link>
      </div>
    );
  }

  return <AgentBuilder agent={agent} />;
}
