import { afterEach, describe, expect, it } from "vitest";
import {
  createAriaResearchTool,
  runAriaResearch,
} from "@/modules/tools/lib/aria-research";
import {
  createProsnoCodeSearchTool,
  runProsnoCodeSearch,
} from "@/modules/tools/lib/prosno-code-search";
import { EXTERNAL_TOOL_TIMEOUT_MS } from "@/modules/tools/lib/external-api";

const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

afterEach(() => {
  delete process.env.ARIA_API_URL;
  delete process.env.ARIA_API_KEY;
  delete process.env.PROSNO_API_URL;
  delete process.env.PROSNO_API_KEY;
});

describe("ARIA and Prosno tools", () => {
  it("reports missing env cleanly without failing unhandled", async () => {
    await expect(runAriaResearch({ query: "test" })).rejects.toThrow(
      /ARIA is not configured/i
    );
    await expect(
      runProsnoCodeSearch({ repo: "org/repo", query: "auth" })
    ).rejects.toThrow(/Prosno is not configured/i);

    const ariaTool = createAriaResearchTool();
    const ariaOut = await ariaTool.invoke({ query: "test" });
    expect(String(ariaOut)).toContain("ARIA error:");

    const prosnoTool = createProsnoCodeSearchTool();
    const prosnoOut = await prosnoTool.invoke({ repo: "org/repo", query: "auth" });
    expect(String(prosnoOut)).toContain("Prosno error:");
  });

  it("sends X-API-Key, uses 25s timeout, and parses JSON & SSE responses", async () => {
    process.env.ARIA_API_URL = "https://aria.example.com/research";
    process.env.ARIA_API_KEY = "aria-key-123";
    process.env.PROSNO_API_URL = "https://prosno.example.com/search";
    process.env.PROSNO_API_KEY = "prosno-key-456";

    let capturedAriaKey: string | null = null;
    let capturedTimeout: number | undefined;

    const ariaRes = await runAriaResearch(
      { query: "pgvector hnsw", depth: "deep" },
      {
        dnsLookup: publicDns,
        fetchFn: async (_url, init, timeoutMs) => {
          capturedAriaKey = new Headers(init?.headers).get("x-api-key");
          capturedTimeout = timeoutMs;
          const sseBody = new ReadableStream({
            start(controller) {
              const enc = new TextEncoder();
              controller.enqueue(enc.encode('data: {"delta":"HNSW "}\n\n'));
              controller.enqueue(enc.encode('data: {"delta":"scales well."}\n\n'));
              controller.enqueue(
                enc.encode(
                  `data: ${JSON.stringify({
                    confidence: 0.92,
                    sources: [{ title: "pgvector docs", url: "https://example.com/pgv" }],
                  })}\n\n`
                )
              );
              controller.enqueue(enc.encode("data: [DONE]\n\n"));
              controller.close();
            },
          });
          return new Response(sseBody, {
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
          });
        },
      }
    );

    expect(capturedAriaKey).toBe("aria-key-123");
    expect(capturedTimeout).toBe(EXTERNAL_TOOL_TIMEOUT_MS);
    expect(EXTERNAL_TOOL_TIMEOUT_MS).toBe(25_000);
    expect(ariaRes.answer).toBe("HNSW scales well.");
    expect(ariaRes.confidence).toBe(0.92);
    expect(ariaRes.sources).toEqual([
      { title: "pgvector docs", url: "https://example.com/pgv" },
    ]);

    const prosnoRes = await runProsnoCodeSearch(
      { repo: "acme/app", query: "session" },
      {
        dnsLookup: publicDns,
        fetchFn: async (_url, init) => {
          expect(new Headers(init?.headers).get("x-api-key")).toBe("prosno-key-456");
          return new Response(
            JSON.stringify({
              summary: "Session check happens in auth middleware.",
              chunks: Array.from({ length: 7 }, (_, i) => ({
                filePath: `src/f${i}.ts`,
                lines: `${i + 1}-${i + 10}`,
                snippet: `const x = ${i};`,
              })),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      }
    );

    expect(prosnoRes.summary).toContain("Session check");
    expect(prosnoRes.chunks).toHaveLength(5);
    expect(prosnoRes.chunks[0]?.filePath).toBe("src/f0.ts");
  });

  it("handles 401, 429, timeouts, and blocks SSRF URLs", async () => {
    process.env.ARIA_API_URL = "https://aria.example.com/research";
    process.env.ARIA_API_KEY = "bad-key";

    await expect(
      runAriaResearch(
        { query: "test" },
        {
          dnsLookup: publicDns,
          fetchFn: async () => new Response("Unauthorized", { status: 401 }),
        }
      )
    ).rejects.toThrow(/401/);

    await expect(
      runAriaResearch(
        { query: "test" },
        {
          dnsLookup: publicDns,
          fetchFn: async () =>
            new Response("Too many requests", {
              status: 429,
              headers: { "Retry-After": "12" },
            }),
        }
      )
    ).rejects.toThrow(/429.*12s/);

    await expect(
      runAriaResearch(
        { query: "test" },
        {
          dnsLookup: publicDns,
          fetchFn: async () => {
            throw new Error("Request timed out after 25000ms");
          },
        }
      )
    ).rejects.toThrow(/timed out/i);

    process.env.PROSNO_API_URL = "http://127.0.0.1:8080/search";
    process.env.PROSNO_API_KEY = "k";
    await expect(
      runProsnoCodeSearch({ repo: "a/b", query: "c" })
    ).rejects.toThrow(/blocked/i);
  });
});
