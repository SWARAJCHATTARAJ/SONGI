import { tool } from "@langchain/core/tools";
import * as cheerio from "cheerio";
import { z } from "zod";
import { safeFetchWithRedirects, trimToolOutput } from "./safe-fetch";

const readWebpageInputSchema = z.object({
  url: z.string().trim().url("A valid http(s) URL is required"),
});

export function createReadWebpageTool() {
  return tool(
    async ({ url }) => {
      try {
        const { response: res, finalUrl } = await safeFetchWithRedirects(
          url,
          {
            headers: {
              "User-Agent": "SongiAgentBot/1.0",
              Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
            },
          },
          10000
        );

        if (!res.ok) {
          return `Read webpage error: HTTP ${res.status} for ${finalUrl.toString()}`;
        }

        const contentType = res.headers.get("content-type") ?? "";
        const raw = await res.text();

        if (
          contentType.includes("text/plain") ||
          contentType.includes("application/json")
        ) {
          return trimToolOutput(raw);
        }

        const $ = cheerio.load(raw);
        $("script, style, noscript, svg, iframe").remove();

        const title = $("title").first().text().trim();
        const bodyText = $("body").text().replace(/\s+/g, " ").trim();

        if (!bodyText) {
          return `No readable text found at ${finalUrl.toString()}.`;
        }

        const header = title
          ? `Title: ${title}\nURL: ${finalUrl.toString()}\n\n`
          : "";
        return trimToolOutput(`${header}${bodyText}`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to read webpage";
        return `Read webpage error: ${message}`;
      }
    },
    {
      name: "read_webpage",
      description:
        "Fetch and extract readable text content from a public webpage URL.",
      schema: readWebpageInputSchema,
    }
  );
}
