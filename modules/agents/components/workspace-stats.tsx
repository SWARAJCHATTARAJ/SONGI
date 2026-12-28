"use client";

import { useQuery } from "@tanstack/react-query";
import { getWorkspaceStatsAction } from "@/modules/agents/actions/stats";

export function WorkspaceStats({ agents }: { agents: number }) {
  const { data } = useQuery({
    queryKey: ["workspace-stats"],
    queryFn: () => getWorkspaceStatsAction(),
  });

  const stats = [
    { label: "Agents", value: agents },
    { label: "Runs, 30 days", value: data?.runs ?? "–" },
    {
      label: "Success rate",
      value: data?.successRate == null ? "–" : `${data.successRate}%`,
    },
    { label: "Tokens, 30 days", value: data?.tokens.toLocaleString() ?? "–" },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-card border-2 border-outline bg-panel px-4 py-3"
        >
          <dt className="text-xs text-muted-foreground">{stat.label}</dt>
          <dd className="font-mono text-2xl font-bold">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}
