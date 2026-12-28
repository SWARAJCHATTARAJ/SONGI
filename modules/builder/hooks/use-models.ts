"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { unwrap } from "@/lib/action-result";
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
    queryFn: async () => unwrap(await getToolAvailabilityAction()),
    staleTime: 5 * 60 * 1000,
  });
}

export function useProviderModels(
  provider: LlmProvider,
  credentialId?: string
) {
  return useQuery({
    queryKey: modelQueryKeys.list(provider, credentialId),
    queryFn: async () => unwrap(await listModelsAction({ provider, credentialId })),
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
    }) => unwrap(await testNodeModelAction(input)),
  });
}
