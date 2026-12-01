"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  getToolAvailabilityAction,
  listModelsAction,
  testNodeModelAction,
} from "@/modules/runtime/actions/models";
import type { LlmProvider } from "@/modules/workflows/lib/schema";

export const modelQueryKeys = {
  list: (provider: LlmProvider, credentialId?: string) =>
    ["provider-models", provider, credentialId ?? "__env__"] as const,
  toolAvailability: ["tool-availability"] as const,
};

export function useToolAvailability() {
  return useQuery({
    queryKey: modelQueryKeys.toolAvailability,
    queryFn: async () => {
      const res = await getToolAvailabilityAction();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useProviderModels(
  provider: LlmProvider,
  credentialId?: string
) {
  return useQuery({
    queryKey: modelQueryKeys.list(provider, credentialId),
    queryFn: async () => {
      const res = await listModelsAction({ provider, credentialId });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useTestNodeModel() {
  return useMutation({
    mutationFn: async (input: {
      provider: LlmProvider;
      modelId: string;
      credentialId?: string;
      mode: "chat" | "tools";
    }) => {
      const res = await testNodeModelAction(input);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}
