import path from "node:path";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import {
  chunkText,
  extractDocumentText,
  getAllowedFileExtension,
} from "@/modules/knowledge/lib/chunker";
import {
  embedTexts,
  getEmbeddingsConfigStatus,
} from "@/modules/knowledge/lib/embeddings";
import { ingestDocumentChunks } from "@/modules/knowledge/lib/search";
import { consumeRateLimit } from "@/modules/runtime/lib/rate-limit";

const ALLOWED_MIME_PREFIXES = [
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "application/pdf",
  "application/octet-stream",
];

export async function POST(
  req: Request,
  context: { params: Promise<{ kbId: string }> }
) {
  let docId: string | null = null;

  try {
    const session = await auth.api.getSession({ headers: req.headers });
    const userId = session?.user?.id;
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { kbId } = await context.params;
    const kb = await prisma.knowledgeBase.findFirst({
      where: { id: kbId, userId },
      select: { id: true },
    });
    if (!kb) {
      return Response.json(
        { error: "Knowledge base not found" },
        { status: 404 }
      );
    }

    const embedStatus = getEmbeddingsConfigStatus();
    if (!embedStatus.configured) {
      const detail = embedStatus.dimensionMismatch
        ? `Configured EMBEDDINGS_DIMENSIONS (${embedStatus.dimensions}) does not match database vector(${embedStatus.columnDimensions}).`
        : `Missing required environment configuration: ${embedStatus.missing.join(", ")}.`;
      return Response.json(
        { error: `Knowledge embeddings are not configured. ${detail}` },
        { status: 503 }
      );
    }

    const rl = await consumeRateLimit({
      key: `upload:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (!rl.allowed) {
      return Response.json(
        { error: "Upload rate limit reached. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const maxBytes = getEnv().UPLOAD_MAX_BYTES;
    const rawContentLen = req.headers.get("content-length");
    if (rawContentLen) {
      const contentLen = Number(rawContentLen);
      if (Number.isFinite(contentLen) && contentLen > maxBytes + 131_072) {
        return Response.json(
          {
            error: `Upload exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
          },
          { status: 413, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const formData = await req.formData().catch(() => null);
    const fileEntry = formData?.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      return Response.json(
        { error: "Multipart form field 'file' is required." },
        { status: 400 }
      );
    }

    if (fileEntry.size <= 0 || fileEntry.size > maxBytes) {
      return Response.json(
        {
          error: `File must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))} MB.`,
        },
        { status: 413, headers: { "Cache-Control": "no-store" } }
      );
    }

    const filename = path
      .basename(fileEntry.name || "document.txt")
      .replace(/[\r\n\0\/\\]/g, "_");
    const ext = getAllowedFileExtension(filename);
    if (!ext) {
      return Response.json(
        { error: "Only .txt, .md, and .pdf files are supported." },
        { status: 415 }
      );
    }

    const mimeType = fileEntry.type || "text/plain";
    const mimeOk = ALLOWED_MIME_PREFIXES.some((p) =>
      mimeType.toLowerCase().startsWith(p)
    );
    if (!mimeOk) {
      return Response.json(
        { error: "Unsupported file content type." },
        { status: 415 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const doc = await prisma.knowledgeDocument.create({
      data: {
        kbId: kb.id,
        userId,
        name: filename.slice(0, 160),
        mimeType: mimeType.slice(0, 100),
        sizeBytes: bytes.byteLength,
        status: "processing",
      },
      select: { id: true },
    });
    docId = doc.id;

    const text = await extractDocumentText({
      buffer: bytes,
      filename,
      mimeType,
    });
    const chunks = chunkText(text);
    if (chunks.length === 0) {
      throw new Error("Document contains no readable text.");
    }

    const embeddings = await embedTexts(chunks, { inputType: "passage" });
    await ingestDocumentChunks({
      kbId: kb.id,
      documentId: doc.id,
      userId,
      sourceName: filename.slice(0, 160),
      chunks,
      embeddings,
    });

    const updated = await prisma.knowledgeDocument.update({
      where: { id: doc.id },
      data: {
        status: "ready",
        chunkCount: chunks.length,
        error: null,
      },
    });

    revalidatePath("/knowledge");
    return Response.json(
      {
        document: {
          id: updated.id,
          kbId: updated.kbId,
          name: updated.name,
          mimeType: updated.mimeType,
          sizeBytes: updated.sizeBytes,
          status: updated.status,
          chunkCount: updated.chunkCount,
          createdAt: updated.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process upload.";
    if (docId) {
      await prisma.knowledgeDocument
        .update({
          where: { id: docId },
          data: { status: "failed", error: message.slice(0, 500) },
        })
        .catch(() => undefined);
    }
    return Response.json({ error: message }, { status: 400 });
  }
}
