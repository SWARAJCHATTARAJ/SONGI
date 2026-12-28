"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@/lib/action-result";
import {
  createCredentialAction,
  deleteCredentialAction,
  listCredentialsAction,
  renameCredentialAction,
  testCredentialAction,
} from "@/modules/credentials/actions";
import type { CredentialPayload } from "@/modules/credentials/lib/types";

export const credentialQueryKeys = {
  all: ["credentials"] as const,
};

export function useCredentials() {
  return useQuery({
    queryKey: credentialQueryKeys.all,
    queryFn: async () => unwrap(await listCredentialsAction()),
  });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; payload: CredentialPayload }) => unwrap(await createCredentialAction(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useRenameCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; name: string }) => unwrap(await renameCredentialAction(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await deleteCredentialAction(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useTestCredential() {
  return useMutation({
    mutationFn: async (id: string) => unwrap(await testCredentialAction(id)),
  });
}
