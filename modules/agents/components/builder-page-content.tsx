"use client";

import Link from "next/link";
import { Spinner } from "@/components/ui/spinner";
import { useAgent } from "@/modules/agents/hooks/use-agents";
import { AgentBuilder } from "@/modules/builder/components/agent-builder";

export function BuilderPageContent({ agentId }: { agentId: string }) {
  const { data: agent, isLoading, error } = useAgent(agentId);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <h2 className="text-lg font-semibold">Agent not found</h2>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error
            ? error.message
            : "This agent does not exist or you do not have access to it."}
        </p>
        <Link
          href="/agents"
          className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground"
        >
          Back to Agents
        </Link>
      </div>
    );
  }

  return <AgentBuilder agent={agent} />;
}
