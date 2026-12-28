"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { withUser } from "@/lib/session";
import {
  getEmbeddingsConfigStatus,
  type EmbeddingsConfigStatus,
} from "@/modules/knowledge/lib/embeddings";

export type KnowledgeDocumentDto = {
  id: string;
  kbId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  error: string | null;
  chunkCount: number;
  createdAt: string;
};

export type KnowledgeBaseDto = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  documents: KnowledgeDocumentDto[];
};

const createKbSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(300).default(""),
});

export async function getKnowledgeConfigStatusAction(): Promise<
  ActionResult<EmbeddingsConfigStatus>
> {
  return withUser("Could not read embeddings configuration.", async () => {
    return { ok: true, data: getEmbeddingsConfigStatus() };
  });
}

export async function listKnowledgeBasesAction(): Promise<
  ActionResult<KnowledgeBaseDto[]>
> {
  return withUser("Could not load knowledge bases.", async (userId) => {
    const rows = await prisma.knowledgeBase.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: {
        documents: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return {
      ok: true,
      data: rows.map((kb) => ({
        id: kb.id,
        name: kb.name,
        description: kb.description,
        createdAt: kb.createdAt.toISOString(),
        updatedAt: kb.updatedAt.toISOString(),
        documents: kb.documents.map((doc) => ({
          id: doc.id,
          kbId: doc.kbId,
          name: doc.name,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          status: doc.status,
          error: doc.error,
          chunkCount: doc.chunkCount,
          createdAt: doc.createdAt.toISOString(),
        })),
      })),
    };
  });
}

export async function createKnowledgeBaseAction(
  rawInput: unknown
): Promise<ActionResult<KnowledgeBaseDto>> {
  return withUser("Could not create knowledge base.", async (userId) => {
    const parsed = createKbSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid knowledge base.");
    }

    const created = await prisma.knowledgeBase.create({
      data: {
        userId,
        name: parsed.data.name,
        description: parsed.data.description,
      },
    });

    revalidatePath("/knowledge");
    return {
      ok: true,
      data: {
        id: created.id,
        name: created.name,
        description: created.description,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        documents: [],
      },
    };
  });
}

export async function deleteKnowledgeBaseAction(
  kbId: string
): Promise<ActionResult<{ id: string }>> {
  return withUser("Could not delete knowledge base.", async (userId) => {
    const deleted = await prisma.knowledgeBase.deleteMany({
      where: { id: kbId, userId },
    });
    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Knowledge base not found");
    }

    revalidatePath("/knowledge");
    return { ok: true, data: { id: kbId } };
  });
}

export async function deleteKbDocumentAction(
  documentId: string
): Promise<ActionResult<{ id: string }>> {
  return withUser("Could not delete document.", async (userId) => {
    const deleted = await prisma.knowledgeDocument.deleteMany({
      where: { id: documentId, userId },
    });
    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Document not found");
    }

    revalidatePath("/knowledge");
    return { ok: true, data: { id: documentId } };
  });
}
