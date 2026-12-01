import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { searchKnowledgeBase } from "@/modules/knowledge/lib/search";

export function createSearchKnowledgeTool(context: {
  userId: string;
  defaultKbId?: string;
}) {
  return tool(
    async ({ kbId, query, topK }) => {
      const targetKbId = kbId?.trim() || context.defaultKbId;
      if (!targetKbId) {
        return "Tool error: No Knowledge Base ID configured or supplied.";
      }

      try {
        const res = await searchKnowledgeBase({
          kbId: targetKbId,
          userId: context.userId,
          query,
          topK: topK ?? 4,
          minScore: 0.35,
        });

        if (res.chunks.length === 0) {
          return "No matching knowledge passages found above the similarity threshold.";
        }

        return `Sources: ${res.sources.join(", ")}\n\n${res.context}`;
      } catch (error) {
        return `Tool error: ${
          error instanceof Error ? error.message : "Knowledge search failed."
        }`;
      }
    },
    {
      name: "search_knowledge",
      description:
        "Search the user's uploaded Knowledge Base documents for relevant snippets and source citations.",
      schema: z.object({
        query: z.string().trim().min(1).describe("Search query string"),
        kbId: z
          .string()
          .trim()
          .optional()
          .describe("Optional knowledge base ID (defaults to configured KB)"),
        topK: z
          .number()
          .int()
          .min(1)
          .max(10)
          .optional()
          .describe("Number of top snippets to return (default 4)"),
      }),
    }
  );
}
