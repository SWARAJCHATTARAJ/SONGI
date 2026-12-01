export const agentQueryKeys = {
  all: ["agents"] as const,
  list: () => [...agentQueryKeys.all, "list"] as const,
  detail: (agentId: string) => [...agentQueryKeys.all, "detail", agentId] as const,
  conversations: (agentId: string) =>
    [...agentQueryKeys.all, "conversations", agentId] as const,
};
