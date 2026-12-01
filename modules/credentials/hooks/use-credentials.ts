"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    queryFn: async () => {
      const res = await listCredentialsAction();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; payload: CredentialPayload }) => {
      const res = await createCredentialAction(input);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useRenameCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; name: string }) => {
      const res = await renameCredentialAction(input);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await deleteCredentialAction(id);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: credentialQueryKeys.all });
    },
  });
}

export function useTestCredential() {
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await testCredentialAction(id);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}
