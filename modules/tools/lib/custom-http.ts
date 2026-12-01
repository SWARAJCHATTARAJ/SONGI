import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { CustomToolConfig } from "@/modules/workflows/lib/schema";
import { assertSafeExternalUrl, fetchWithTimeout, trimToolOutput } from "./trim";

const customHttpInputSchema = z.object({
  queryParams: z.record(z.string(), z.string()).optional(),
  body: z.string().max(4000).optional(),
});

export function createCustomHttpTool(config: CustomToolConfig) {
  return tool(
    async ({ queryParams, body }) => {
      try {
        const targetUrl = assertSafeExternalUrl(config.url);
        if (queryParams) {
          for (const [k, v] of Object.entries(queryParams)) {
            targetUrl.searchParams.set(k, v);
          }
        }

        const res = await fetchWithTimeout(
          targetUrl.toString(),
          {
            method: config.method,
            headers: {
              Accept: "application/json, text/plain;q=0.9",
              ...(config.method === "POST"
                ? { "Content-Type": "application/json" }
                : {}),
              ...config.headers,
            },
            body: config.method === "POST" ? body : undefined,
          },
          config.timeoutMs
        );

        const text = await res.text();
        if (!res.ok) {
          return `Custom HTTP error (${res.status}): ${trimToolOutput(text, 800)}`;
        }
        return trimToolOutput(text);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "HTTP request failed";
        return `Custom HTTP error: ${message}`;
      }
    },
    {
      name: config.name,
      description: config.description,
      schema: customHttpInputSchema,
    }
  );
}
