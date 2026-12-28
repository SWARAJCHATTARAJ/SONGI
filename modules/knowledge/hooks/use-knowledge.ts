"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@/lib/action-result";
import {
  createKnowledgeBaseAction,
  deleteKbDocumentAction,
  deleteKnowledgeBaseAction,
  getKnowledgeConfigStatusAction,
  listKnowledgeBasesAction,
} from "@/modules/knowledge/actions";

export const knowledgeQueryKeys = {
  all: ["knowledge-bases"] as const,
  config: ["knowledge-config-status"] as const,
};

export function useKnowledgeConfigStatus() {
  return useQuery({
    queryKey: knowledgeQueryKeys.config,
    queryFn: async () => unwrap(await getKnowledgeConfigStatusAction()),
  });
}

export function useKnowledgeBases() {
  return useQuery({
    queryKey: knowledgeQueryKeys.all,
    queryFn: async () => unwrap(await listKnowledgeBasesAction()),
  });
}

export function useCreateKnowledgeBase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description?: string }) => unwrap(await createKnowledgeBaseAction(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}

export function useDeleteKnowledgeBase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (kbId: string) => unwrap(await deleteKnowledgeBaseAction(kbId)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}

export function useDeleteKbDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (documentId: string) => unwrap(await deleteKbDocumentAction(documentId)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}
