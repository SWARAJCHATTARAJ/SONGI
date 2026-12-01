"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";
import type { CanvasState, StarterPrompts } from "@/modules/workflows/lib/schema";

export function useAgents() {
  return useQuery({
    queryKey: agentQueryKeys.list(),
    queryFn: async () => {
      const res = await listAgentsAction();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

export function useAgent(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.detail(agentId),
    queryFn: async () => {
      const res = await getAgentAction(agentId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    enabled: Boolean(agentId),
  });
}

export function useAgentConversations(agentId: string) {
  return useQuery({
    queryKey: agentQueryKeys.conversations(agentId),
    queryFn: async () => {
      const res = await getAgentConversationsAction(agentId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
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
    }) => {
      const res = await createAgentAction(input);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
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
    }) => {
      const res = await updateAgentMetadataAction({ agentId, ...input });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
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
    }) => {
      const res = await saveAgentCanvasAction({ agentId, ...input });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(agentQueryKeys.detail(agentId), updated);
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
    },
  });
}

export function useDeleteAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (agentId: string) => {
      const res = await deleteAgentAction(agentId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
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
    mutationFn: async () => {
      const res = await createConversationAction(agentId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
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
    mutationFn: async (conversationId: string) => {
      const res = await deleteConversationAction(agentId, conversationId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agentId),
      });
    },
  });
}
