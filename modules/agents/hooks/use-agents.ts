"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@/lib/action-result";
import {
  createAgentAction,
  createConversationAction,
  deleteAgentAction,
  deleteConversationAction,
  getAgentAction,
  getAgentConversationsAction,
  listAgentsAction,
  saveAgentCanvasAction,
  updateAgentMetadataAction,
} from "@/modules/agents/actions";
import {
  getLatestNodeStatusesAction,
  getWebhookInfoAction,
  listAgentRunsAction,
  regenerateWebhookSecretAction,
  rerunWithSameInputAction,
} from "@/modules/agents/actions/automation";
import {
  clearConversationMemoryAction,
  duplicateAgentAction,
  importAgentAction,
  listAgentVersionsAction,
  publishAgentAction,
  restoreAgentVersionAction,
} from "@/modules/agents/actions/sharing";
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";
import type { CanvasState, StarterPrompts } from "@/modules/workflows/lib/schema";

export function useAgents() {
  return useQuery({
    queryKey: agentQueryKeys.list(),
    queryFn: async () => unwrap(await listAgentsAction()),
  });
}

export function useAgent(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.detail(agentId),
    queryFn: async () => unwrap(await getAgentAction(agentId)),
    enabled: Boolean(agentId),
  });
}

export function useAgentConversations(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.conversations(agentId),
    queryFn: async () => unwrap(await getAgentConversationsAction(agentId)),
    enabled: Boolean(agentId),
  });
}

export function useCreateAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      templateId?: string;
      name: string;
      description?: string;
      icon?: string;
      welcomeMessage?: string;
      starterPrompts?: StarterPrompts;
    }) => unwrap(await createAgentAction(input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useUpdateAgentMetadata(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      description?: string;
      icon?: string;
      welcomeMessage?: string;
      starterPrompts?: StarterPrompts;
    }) => unwrap(await updateAgentMetadataAction({ agentId, ...input })),
    onSuccess: (updated) => {
      queryClient.setQueryData(agentQueryKeys.detail(agentId), updated);
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useSaveAgentCanvas(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      canvas: CanvasState;
      name?: string;
      description?: string;
      welcomeMessage?: string;
      starterPrompts?: StarterPrompts;
    }) => unwrap(await saveAgentCanvasAction({ agentId, ...input })),
    onSuccess: (updated) => {
      queryClient.setQueryData(agentQueryKeys.detail(agentId), updated);
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useDeleteAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (agentId: string) => unwrap(await deleteAgentAction(agentId)),
    onSuccess: (_, agentId) => {
      queryClient.removeQueries({ queryKey: agentQueryKeys.detail(agentId) });
      queryClient.removeQueries({
        queryKey: agentQueryKeys.conversations(agentId),
      });
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useCreateConversation(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await createConversationAction(agentId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agentId),
      });
    },
  });
}

export function useDeleteConversation(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => unwrap(await deleteConversationAction(agentId, conversationId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agentId),
      });
    },
  });
}

export function useAgentWebhook(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.webhook(agentId),
    queryFn: async () => unwrap(await getWebhookInfoAction(agentId)),
    enabled: Boolean(agentId),
  });
}

export function useRegenerateWebhookSecret(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await regenerateWebhookSecretAction(agentId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.webhook(agentId),
      });
    },
  });
}

export function useAgentRuns(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.runs(agentId),
    queryFn: async () => unwrap(await listAgentRunsAction(agentId)),
    enabled: Boolean(agentId),
    refetchInterval: (query) => {
      const list = query.state.data;
      const hasRunning = Array.isArray(list)
        ? list.some((r) => r.status === "running")
        : false;
      return hasRunning ? 2000 : false;
    },
  });
}

export function useLatestNodeStatuses(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.nodeStatuses(agentId),
    queryFn: async () => unwrap(await getLatestNodeStatusesAction(agentId)),
    enabled: Boolean(agentId),
  });
}

export function useRerunWorkflow(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sourceRunId: string) => unwrap(await rerunWithSameInputAction(agentId, sourceRunId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.runs(agentId),
      });
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.nodeStatuses(agentId),
      });
    },
  });
}

export function useAgentVersions(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.versions(agentId),
    queryFn: async () => unwrap(await listAgentVersionsAction(agentId)),
    enabled: Boolean(agentId),
  });
}

export function usePublishAgent(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (note: string) => unwrap(await publishAgentAction({ agentId, note })),
    onSuccess: (data) => {
      queryClient.setQueryData(agentQueryKeys.detail(agentId), data.agent);
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.versions(agentId),
      });
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useRestoreAgentVersion(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (versionId: string) => unwrap(await restoreAgentVersionAction({ agentId, versionId })),
    onSuccess: (updated) => {
      queryClient.setQueryData(agentQueryKeys.detail(agentId), updated);
    },
  });
}

export function useDuplicateAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (agentId: string) => unwrap(await duplicateAgentAction(agentId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useImportAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: unknown) => unwrap(await importAgentAction(payload)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useClearConversationMemory(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => unwrap(await clearConversationMemoryAction({
        agentId,
        conversationId,
      })),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agentId),
      });
    },
  });
}
