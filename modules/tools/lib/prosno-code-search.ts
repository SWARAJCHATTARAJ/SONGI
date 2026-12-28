import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import {
  callExternalToolApi,
  type ExternalApiDeps,
} from "./external-api";
import { trimToolOutput } from "./safe-fetch";

export const prosnoCodeSearchInputSchema = z.object({
  repo: z.string().trim().min(1, "Repository is required").max(200),
  query: z.string().trim().min(1, "Search query is required").max(600),
});

export const prosnoCodeSearchOutputSchema = z.object({
  summary: z.string(),
  chunks: z
    .array(
      z.object({
        filePath: z.string(),
        lines: z.string(),
        snippet: z.string(),
      })
    )
    .max(5)
    .default([]),
});

export type ProsnoCodeSearchInput = z.infer<typeof prosnoCodeSearchInputSchema>;
export type ProsnoCodeSearchOutput = z.infer<
  typeof prosnoCodeSearchOutputSchema
>;

function readProsnoConfig() {
  try {
    const env = getEnv();
    return { url: env.PROSNO_API_URL, apiKey: env.PROSNO_API_KEY };
  } catch {
    return {
      url: process.env.PROSNO_API_URL?.trim() || undefined,
      apiKey: process.env.PROSNO_API_KEY?.trim() || undefined,
    };
  }
}

function formatLinesField(item: Record<string, unknown>): string {
  if (typeof item.lines === "string" && item.lines.trim()) {
    return item.lines.trim();
  }
  if (Array.isArray(item.lines) && item.lines.length >= 2) {
    return `${item.lines[0]}-${item.lines[1]}`;
  }
  const start = item.startLine ?? item.start_line;
  const end = item.endLine ?? item.end_line;
  if (typeof start === "number" && typeof end === "number") {
    return `${start}-${end}`;
  }
  if (typeof start === "number") {
    return String(start);
  }
  return "";
}

function normalizeProsnoResponse(raw: unknown): ProsnoCodeSearchOutput {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawChunks = Array.isArray(obj.chunks)
    ? obj.chunks
    : Array.isArray(obj.results)
      ? obj.results
      : [];

  const chunks = rawChunks
    .slice(0, 5)
    .map((c) => {
      if (!c || typeof c !== "object") return null;
      const item = c as Record<string, unknown>;
      const filePath = String(
        item.filePath ?? item.file_path ?? item.path ?? ""
      ).trim();
      const snippet = trimToolOutput(
        String(item.snippet ?? item.content ?? item.code ?? ""),
        600
      );
      if (!filePath && !snippet) return null;
      return {
        filePath: filePath || "unknown",
        lines: formatLinesField(item),
        snippet,
      };
    })
    .filter(
      (c): c is { filePath: string; lines: string; snippet: string } =>
        c !== null
    );

  const rawSummary =
    typeof obj.summary === "string"
      ? obj.summary
      : typeof obj.answer === "string"
        ? obj.summary ?? obj.answer
        : "";

  return prosnoCodeSearchOutputSchema.parse({
    summary: trimToolOutput(String(rawSummary ?? ""), 1500),
    chunks,
  });
}

export async function runProsnoCodeSearch(
  rawInput: ProsnoCodeSearchInput,
  deps?: ExternalApiDeps
): Promise<ProsnoCodeSearchOutput> {
  const input = prosnoCodeSearchInputSchema.parse(rawInput);
  const cfg = readProsnoConfig();

  const raw = await callExternalToolApi({
    serviceName: "Prosno",
    url: cfg.url,
    apiKey: cfg.apiKey,
    missingEnvMessage:
      "Prosno is not configured. Set PROSNO_API_URL and PROSNO_API_KEY in .env to enable prosno_code_search.",
    body: {
      repo: input.repo,
      query: input.query,
    },
    deps,
  });

  return normalizeProsnoResponse(raw);
}

export function createProsnoCodeSearchTool(deps?: ExternalApiDeps) {
  return tool(
    async ({ repo, query }) => {
      try {
        const result = await runProsnoCodeSearch({ repo, query }, deps);
        return trimToolOutput(JSON.stringify(result));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Prosno code search failed.";
        return `Prosno error: ${message}`;
      }
    },
    {
      name: "prosno_code_search",
      description:
        "Search and explain code inside a repository via Prosno, returning a summary and top 5 matching code chunks.",
      schema: prosnoCodeSearchInputSchema,
    }
  );
}
