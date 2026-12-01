"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    queryFn: async () => {
      const res = await getKnowledgeConfigStatusAction();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

export function useKnowledgeBases() {
  return useQuery({
    queryKey: knowledgeQueryKeys.all,
    queryFn: async () => {
      const res = await listKnowledgeBasesAction();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
  });
}

export function useCreateKnowledgeBase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description?: string }) => {
      const res = await createKnowledgeBaseAction(input);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}

export function useDeleteKnowledgeBase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (kbId: string) => {
      const res = await deleteKnowledgeBaseAction(kbId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}

export function useDeleteKbDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (documentId: string) => {
      const res = await deleteKbDocumentAction(documentId);
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
    },
  });
}
