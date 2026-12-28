import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { fetchWithTimeout, trimToolOutput } from "./safe-fetch";

const webSearchInputSchema = z.object({
  query: z.string().trim().min(1, "Search query is required").max(400),
  maxResults: z.number().int().min(1).max(8).default(5),
});

type TavilyResult = {
  title?: string;
  url?: string;
  content?: string;
};

type TavilyResponse = {
  answer?: string;
  results?: TavilyResult[];
};

export function createWebSearchTool() {
  return tool(
    async ({ query, maxResults }) => {
      const apiKey = getEnv().TAVILY_API_KEY;
      if (!apiKey) {
        return "Web search error: TAVILY_API_KEY is not configured. Add TAVILY_API_KEY to .env to enable web search.";
      }

      try {
        const res = await fetchWithTimeout(
          "https://api.tavily.com/search",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              api_key: apiKey,
              query,
              max_results: maxResults,
              include_answer: true,
            }),
          },
          12000
        );

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          return `Web search error: Tavily returned HTTP ${res.status}${
            text ? ` - ${text.slice(0, 200)}` : ""
          }`;
        }

        const data = (await res.json()) as TavilyResponse;
        const lines: string[] = [];

        if (data.answer) {
          lines.push(`Summary: ${data.answer}`);
        }

        const results = data.results ?? [];
        if (results.length === 0 && lines.length === 0) {
          return `No web search results found for "${query}".`;
        }

        for (const [idx, item] of results.entries()) {
          const snippet = (item.content ?? "").replace(/\s+/g, " ").slice(0, 500);
          lines.push(
            `${idx + 1}. ${item.title ?? "Untitled"}\nURL: ${
              item.url ?? ""
            }\nSnippet: ${snippet}`
          );
        }

        return trimToolOutput(lines.join("\n\n"));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown search error";
        return `Web search error: ${message}`;
      }
    },
    {
      name: "web_search",
      description: "Search the web using Tavily and return summarized results with URLs.",
      schema: webSearchInputSchema,
    }
  );
}
