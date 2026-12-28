import {
  type DnsLookupFn,
  type fetchWithTimeout,
  safeFetchWithRedirects,
} from "./safe-fetch";

export const EXTERNAL_TOOL_TIMEOUT_MS = 25_000;

export type ExternalApiDeps = {
  dnsLookup?: DnsLookupFn;
  fetchFn?: typeof fetchWithTimeout;
  timeoutMs?: number;
};

async function parseSseStreamToObject(
  response: Response
): Promise<Record<string, unknown>> {
  if (!response.body) {
    throw new Error("Empty SSE response stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulatedText = "";
  let mergedPayload: Record<string, unknown> = {};

  const handleDataLine = (rawJson: string) => {
    const trimmed = rawJson.trim();
    if (!trimmed || trimmed === "[DONE]") return;

    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const delta =
          typeof obj.delta === "string"
            ? obj.delta
            : typeof obj.token === "string"
              ? obj.token
              : typeof obj.text === "string" && obj.type === "token"
                ? obj.text
                : undefined;
        if (delta !== undefined) {
          accumulatedText += delta;
        }
        const nested =
          obj.result && typeof obj.result === "object"
            ? (obj.result as Record<string, unknown>)
            : obj.data && typeof obj.data === "object"
              ? (obj.data as Record<string, unknown>)
              : obj;
        mergedPayload = { ...mergedPayload, ...nested };
      } else if (typeof parsed === "string") {
        accumulatedText += parsed;
      }
    } catch {
      accumulatedText += trimmed;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith("data:")) {
          handleDataLine(line.slice(5));
        }
      }
    }
  }

  if (buffer.trim()) {
    for (const line of buffer.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        handleDataLine(line.slice(5));
      }
    }
  }

  if (accumulatedText && typeof mergedPayload.answer !== "string") {
    mergedPayload.answer = accumulatedText;
  }
  if (accumulatedText && typeof mergedPayload.summary !== "string") {
    mergedPayload.summary = accumulatedText;
  }

  return mergedPayload;
}

export async function callExternalToolApi(params: {
  serviceName: string;
  url: string | undefined;
  apiKey: string | undefined;
  missingEnvMessage: string;
  body: Record<string, unknown>;
  deps?: ExternalApiDeps;
}): Promise<unknown> {
  if (!params.url || !params.apiKey) {
    throw new Error(params.missingEnvMessage);
  }

  const timeoutMs = params.deps?.timeoutMs ?? EXTERNAL_TOOL_TIMEOUT_MS;
  const { response } = await safeFetchWithRedirects(
    params.url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "X-API-Key": params.apiKey,
      },
      body: JSON.stringify(params.body),
    },
    timeoutMs,
    {
      dnsLookup: params.deps?.dnsLookup,
      fetchFn: params.deps?.fetchFn,
    }
  );

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `${params.serviceName} authentication failed (${response.status}). Check your API key.`
    );
  }

  if (response.status === 429) {
    const retryAfter = response.headers.get("retry-after");
    throw new Error(
      retryAfter
        ? `${params.serviceName} rate limit reached (429). Retry after ${retryAfter}s.`
        : `${params.serviceName} rate limit reached (429). Try again shortly.`
    );
  }

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(
      `${params.serviceName} returned HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 200)}` : ""}`
    );
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("text/event-stream")) {
    return parseSseStreamToObject(response);
  }

  return response.json();
}
