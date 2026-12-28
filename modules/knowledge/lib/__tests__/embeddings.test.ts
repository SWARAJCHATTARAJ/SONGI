import { afterEach, describe, expect, it } from "vitest";
import {
  EmbeddingsConfigurationError,
  embedTexts,
  getEmbeddingsConfigStatus,
  resolveEmbeddingConfig,
} from "@/modules/knowledge/lib/embeddings";

afterEach(() => {
  delete process.env.EMBEDDINGS_API_KEY;
  delete process.env.EMBEDDINGS_BASE_URL;
  delete process.env.EMBEDDINGS_MODEL;
  delete process.env.EMBEDDINGS_DIMENSIONS;
});

describe("embeddings configuration, batching, and retry", () => {
  it("needs only an API key and defaults to Mistral", () => {
    const emptyStatus = getEmbeddingsConfigStatus();
    expect(emptyStatus.configured).toBe(false);
    expect(emptyStatus.missing).toEqual(["EMBEDDINGS_API_KEY"]);
    expect(() => resolveEmbeddingConfig()).toThrow(EmbeddingsConfigurationError);

    process.env.EMBEDDINGS_API_KEY = "test-key";
    expect(getEmbeddingsConfigStatus().configured).toBe(true);
    expect(resolveEmbeddingConfig()).toMatchObject({
      model: "mistral-embed",
      url: "https://api.mistral.ai/v1/embeddings",
      dimensions: 1024,
    });
  });

  it("rejects mismatched EMBEDDINGS_DIMENSIONS against vector(1024) column", () => {
    process.env.EMBEDDINGS_API_KEY = "test-test";
    process.env.EMBEDDINGS_MODEL = "mistral-embed";
    process.env.EMBEDDINGS_DIMENSIONS = "1536";

    const status = getEmbeddingsConfigStatus();
    expect(status.configured).toBe(false);
    expect(status.dimensionMismatch).toBe(true);
    expect(() => resolveEmbeddingConfig()).toThrow(/vector\(1024\)/);
  });

  it("batches inputs and retries 429/5xx with backoff", async () => {
    process.env.EMBEDDINGS_API_KEY = "test-test";
    process.env.EMBEDDINGS_MODEL = "mistral-embed";
    process.env.EMBEDDINGS_DIMENSIONS = "1024";

    let callCount = 0;
    const mockFetch: typeof fetch = async (_url, init) => {
      callCount += 1;
      const body = JSON.parse(String(init?.body)) as { input: string[] };
      if (callCount === 1) {
        return new Response("rate limited", {
          status: 429,
          headers: { "Retry-After": "0" },
        });
      }
      return new Response(
        JSON.stringify({
          data: body.input.map((_, index) => ({
            index,
            embedding: Array.from({ length: 1024 }, () => 0.1),
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const vectors = await embedTexts(["a", "b", "c"], {
      batchSize: 2,
      maxRetries: 2,
      baseBackoffMs: 5,
      fetchImpl: mockFetch,
    });

    expect(vectors).toHaveLength(3);
    expect(vectors[0]).toHaveLength(1024);
    expect(callCount).toBe(3); // 1 failed batch-1 + 1 retried batch-1 + 1 batch-2
  });

  it("does not retry 401 errors and surfaces clear error", async () => {
    process.env.EMBEDDINGS_API_KEY = "test-bad";
    process.env.EMBEDDINGS_MODEL = "mistral-embed";

    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response("Unauthorized", { status: 401 });
    };

    await expect(
      embedTexts(["hello"], {
        maxRetries: 2,
        baseBackoffMs: 5,
        fetchImpl: mockFetch,
      })
    ).rejects.toThrow(/401/);
    expect(calls).toBe(1);
  });
});
