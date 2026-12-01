import { afterEach, describe, expect, it } from "vitest";
import {
  EmbeddingsConfigurationError,
  embedTexts,
  getEmbeddingsConfigStatus,
  resolveEmbeddingConfig,
} from "@/modules/knowledge/lib/embeddings";

afterEach(() => {
  delete process.env.NVIDIA_API_KEY;
  delete process.env.NVIDIA_BASE_URL;
  delete process.env.EMBEDDINGS_MODEL;
  delete process.env.EMBEDDINGS_DIMENSIONS;
});

describe("NVIDIA NIM embeddings configuration, batching, and retry", () => {
  it("reports missing NVIDIA_API_KEY and EMBEDDINGS_MODEL without guessing defaults", () => {
    const emptyStatus = getEmbeddingsConfigStatus();
    expect(emptyStatus.configured).toBe(false);
    expect(emptyStatus.model).toBeNull();
    expect(emptyStatus.missing).toEqual(["NVIDIA_API_KEY", "EMBEDDINGS_MODEL"]);

    process.env.NVIDIA_API_KEY = "nvapi-test";
    const missingModel = getEmbeddingsConfigStatus();
    expect(missingModel.configured).toBe(false);
    expect(missingModel.missing).toEqual(["EMBEDDINGS_MODEL"]);
    expect(() => resolveEmbeddingConfig()).toThrow(EmbeddingsConfigurationError);

    process.env.EMBEDDINGS_MODEL = "nvidia/nv-embedqa-e5-v5";
    const ready = getEmbeddingsConfigStatus();
    expect(ready.configured).toBe(true);
    expect(ready.dimensions).toBe(1024);
  });

  it("rejects mismatched EMBEDDINGS_DIMENSIONS against vector(1024) column", () => {
    process.env.NVIDIA_API_KEY = "nvapi-test";
    process.env.EMBEDDINGS_MODEL = "nvidia/nv-embedqa-e5-v5";
    process.env.EMBEDDINGS_DIMENSIONS = "1536";

    const status = getEmbeddingsConfigStatus();
    expect(status.configured).toBe(false);
    expect(status.dimensionMismatch).toBe(true);
    expect(() => resolveEmbeddingConfig()).toThrow(/vector\(1024\)/);
  });

  it("batches inputs and retries 429/5xx with backoff", async () => {
    process.env.NVIDIA_API_KEY = "nvapi-test";
    process.env.EMBEDDINGS_MODEL = "nvidia/nv-embedqa-e5-v5";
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
    process.env.NVIDIA_API_KEY = "nvapi-bad";
    process.env.EMBEDDINGS_MODEL = "nvidia/nv-embedqa-e5-v5";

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
