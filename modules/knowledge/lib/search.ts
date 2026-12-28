import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { embedTexts } from "./embeddings";

export type RetrievedChunk = {
  id: string;
  documentId: string;
  sourceName: string;
  chunkIndex: number;
  content: string;
  score: number;
};

export type KnowledgeSearchResult = {
  chunks: RetrievedChunk[];
  sources: string[];
  context: string;
};

export function formatVectorLiteral(vector: number[]): string {
  for (const val of vector) {
    if (!Number.isFinite(val)) {
      throw new Error("Embedding vector contains non-finite values.");
    }
  }
  return `[${vector.join(",")}]`;
}

export function formatKnowledgeResult(
  chunks: RetrievedChunk[]
): KnowledgeSearchResult {
  const sources = Array.from(new Set(chunks.map((c) => c.sourceName)));
  const context = chunks
    .map(
      (c, i) =>
        `[${i + 1}] (${c.sourceName}, score ${c.score.toFixed(2)})\n${c.content}`
    )
    .join("\n\n");

  return { chunks, sources, context };
}

export async function ingestDocumentChunks(params: {
  kbId: string;
  documentId: string;
  userId: string;
  sourceName: string;
  chunks: string[];
  embeddings: number[][];
}): Promise<void> {
  if (params.chunks.length !== params.embeddings.length) {
    throw new Error("Chunks and embeddings count mismatch.");
  }

  for (let i = 0; i < params.chunks.length; i += 1) {
    const content = params.chunks[i];
    const vector = params.embeddings[i];
    if (!content || !vector) continue;

    const id = crypto.randomUUID();
    const vecLiteral = formatVectorLiteral(vector);

    await prisma.$executeRaw`
      INSERT INTO "knowledge_chunk" (
        "id", "kb_id", "document_id", "user_id", "source_name", "chunk_index", "content", "embedding", "created_at"
      )
      VALUES (
        ${id},
        ${params.kbId},
        ${params.documentId},
        ${params.userId},
        ${params.sourceName},
        ${i},
        ${content},
        ${vecLiteral}::vector,
        NOW()
      )
    `;
  }
}

export async function searchKnowledgeBase(params: {
  kbId: string;
  userId: string;
  query: string;
  topK?: number;
  minScore?: number;
  embedFn?: (query: string) => Promise<number[]>;
  signal?: AbortSignal;
}): Promise<KnowledgeSearchResult> {
  const query = params.query.trim();
  if (!query) {
    return { chunks: [], sources: [], context: "" };
  }

  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: params.kbId, userId: params.userId },
    select: { id: true },
  });
  if (!kb) {
    throw new Error("Knowledge base not found or access denied.");
  }

  const topK = Math.max(1, Math.min(20, Math.round(params.topK ?? 4)));
  const minScore = Math.max(0, Math.min(1, params.minScore ?? 0.35));

  const queryVec = params.embedFn
    ? await params.embedFn(query)
    : (
        await embedTexts([query], {
          inputType: "query",
          signal: params.signal,
        })
      )[0];

  if (!queryVec || queryVec.length === 0) {
    return { chunks: [], sources: [], context: "" };
  }

  const vecLiteral = formatVectorLiteral(queryVec);
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      document_id: string;
      source_name: string;
      chunk_index: number;
      content: string;
      score: number;
    }>
  >`
    SELECT
      "id",
      "document_id",
      "source_name",
      "chunk_index",
      "content",
      (1 - ("embedding" <=> ${vecLiteral}::vector))::float8 AS "score"
    FROM "knowledge_chunk"
    WHERE "kb_id" = ${params.kbId}
      AND "user_id" = ${params.userId}
      AND (1 - ("embedding" <=> ${vecLiteral}::vector)) >= ${minScore}
    ORDER BY "embedding" <=> ${vecLiteral}::vector ASC
    LIMIT ${topK}
  `;

  const chunks: RetrievedChunk[] = rows.map((r) => ({
    id: r.id,
    documentId: r.document_id,
    sourceName: r.source_name,
    chunkIndex: r.chunk_index,
    content: r.content,
    score: Number(r.score),
  }));

  return formatKnowledgeResult(chunks);
}
