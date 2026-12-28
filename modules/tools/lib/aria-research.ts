import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import {
  callExternalToolApi,
  type ExternalApiDeps,
} from "./external-api";
import { trimToolOutput } from "./safe-fetch";

export const ariaResearchInputSchema = z.object({
  query: z.string().trim().min(1, "Research query is required").max(800),
  depth: z.enum(["quick", "standard", "deep"]).optional(),
});

export const ariaResearchOutputSchema = z.object({
  answer: z.string(),
  confidence: z.number().min(0).max(1).optional(),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string(),
      })
    )
    .default([]),
});

export type AriaResearchInput = z.infer<typeof ariaResearchInputSchema>;
export type AriaResearchOutput = z.infer<typeof ariaResearchOutputSchema>;

function readAriaConfig() {
  try {
    const env = getEnv();
    return { url: env.ARIA_API_URL, apiKey: env.ARIA_API_KEY };
  } catch {
    return {
      url: process.env.ARIA_API_URL?.trim() || undefined,
      apiKey: process.env.ARIA_API_KEY?.trim() || undefined,
    };
  }
}

function normalizeAriaResponse(raw: unknown): AriaResearchOutput {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawSources = Array.isArray(obj.sources) ? obj.sources : [];
  const sources = rawSources
    .map((s) => {
      if (!s || typeof s !== "object") return null;
      const item = s as Record<string, unknown>;
      const url = typeof item.url === "string" ? item.url.trim() : "";
      if (!url) return null;
      const title =
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim().slice(0, 200)
          : url;
      return { title, url: url.slice(0, 500) };
    })
    .filter((s): s is { title: string; url: string } => s !== null)
    .slice(0, 8);

  const rawAnswer =
    typeof obj.answer === "string"
      ? obj.answer
      : typeof obj.summary === "string"
        ? obj.summary
        : typeof obj.text === "string"
          ? obj.text
          : "";

  const confidence =
    typeof obj.confidence === "number" &&
    Number.isFinite(obj.confidence) &&
    obj.confidence >= 0 &&
    obj.confidence <= 1
      ? obj.confidence
      : undefined;

  return ariaResearchOutputSchema.parse({
    answer: trimToolOutput(rawAnswer, 3000),
    ...(confidence !== undefined ? { confidence } : {}),
    sources,
  });
}

export async function runAriaResearch(
  rawInput: AriaResearchInput,
  deps?: ExternalApiDeps
): Promise<AriaResearchOutput> {
  const input = ariaResearchInputSchema.parse(rawInput);
  const cfg = readAriaConfig();

  const raw = await callExternalToolApi({
    serviceName: "ARIA",
    url: cfg.url,
    apiKey: cfg.apiKey,
    missingEnvMessage:
      "ARIA is not configured. Set ARIA_API_URL and ARIA_API_KEY in .env to enable aria_research.",
    body: {
      query: input.query,
      ...(input.depth ? { depth: input.depth } : {}),
    },
    deps,
  });

  return normalizeAriaResponse(raw);
}

export function createAriaResearchTool(deps?: ExternalApiDeps) {
  return tool(
    async ({ query, depth }) => {
      try {
        const result = await runAriaResearch({ query, depth }, deps);
        return trimToolOutput(JSON.stringify(result));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "ARIA research failed.";
        return `ARIA error: ${message}`;
      }
    },
    {
      name: "aria_research",
      description:
        "Run deep or quick research using ARIA and return a structured answer with confidence and cited sources.",
      schema: ariaResearchInputSchema,
    }
  );
}
