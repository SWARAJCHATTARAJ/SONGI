export const agentQueryKeys = {
  all: ["agents"] as const,
  list: () => [...agentQueryKeys.all, "list"] as const,
  detail: (agentId: string) =>
    [...agentQueryKeys.all, "detail", agentId] as const,
  conversations: (agentId: string) =>
    [...agentQueryKeys.all, "conversations", agentId] as const,
  runs: (agentId: string) => [...agentQueryKeys.all, "runs", agentId] as const,
  webhook: (agentId: string) =>
    [...agentQueryKeys.all, "webhook", agentId] as const,
  nodeStatuses: (agentId: string) =>
    [...agentQueryKeys.all, "nodeStatuses", agentId] as const,
  versions: (agentId: string) =>
    [...agentQueryKeys.all, "versions", agentId] as const,
};
