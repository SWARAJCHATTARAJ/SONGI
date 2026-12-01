"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { ActionResult } from "@/modules/agents/actions";
import {
  getEmbeddingsConfigStatus,
  type EmbeddingsConfigStatus,
} from "@/modules/knowledge/lib/embeddings";

async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user?.id ?? null;
}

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
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }
    return { ok: true, data: getEmbeddingsConfigStatus() };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not read embeddings configuration.",
      code: "INTERNAL",
    };
  }
}

export async function listKnowledgeBasesAction(): Promise<
  ActionResult<KnowledgeBaseDto[]>
> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not load knowledge bases.",
      code: "INTERNAL",
    };
  }
}

export async function createKnowledgeBaseAction(
  rawInput: unknown
): Promise<ActionResult<KnowledgeBaseDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = createKbSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid knowledge base.",
        code: "VALIDATION",
      };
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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not create knowledge base.",
      code: "INTERNAL",
    };
  }
}

export async function deleteKnowledgeBaseAction(
  kbId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const deleted = await prisma.knowledgeBase.deleteMany({
      where: { id: kbId, userId },
    });
    if (deleted.count === 0) {
      return { ok: false, error: "Knowledge base not found", code: "NOT_FOUND" };
    }

    revalidatePath("/knowledge");
    return { ok: true, data: { id: kbId } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not delete knowledge base.",
      code: "INTERNAL",
    };
  }
}

export async function deleteKbDocumentAction(
  documentId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const deleted = await prisma.knowledgeDocument.deleteMany({
      where: { id: documentId, userId },
    });
    if (deleted.count === 0) {
      return { ok: false, error: "Document not found", code: "NOT_FOUND" };
    }

    revalidatePath("/knowledge");
    return { ok: true, data: { id: documentId } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not delete document.",
      code: "INTERNAL",
    };
  }
}
