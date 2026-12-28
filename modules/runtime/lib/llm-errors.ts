export type LlmErrorCode =
  | "model_not_found"
  | "unauthorized"
  | "rate_limit"
  | "timeout"
  | "server_error"
  | "unknown";

export type ClassifiedLlmError = {
  code: LlmErrorCode;
  status?: number;
  retryAfterSeconds?: number;
  retryable: boolean;
  userMessage: string;
  rawMessage: string;
};

type ErrorLike = {
  message?: unknown;
  status?: unknown;
  statusCode?: unknown;
  code?: unknown;
  type?: unknown;
  name?: unknown;
  headers?: unknown;
  error?: { code?: unknown; type?: unknown; message?: unknown };
  response?: { status?: unknown; headers?: unknown };
  cause?: unknown;
};

function extractStatus(err: ErrorLike): number | undefined {
  for (const candidate of [
    err.status,
    err.statusCode,
    err.response?.status,
    (err.cause as ErrorLike | undefined)?.status,
    (err.cause as ErrorLike | undefined)?.statusCode,
  ]) {
    if (typeof candidate === "number" && candidate >= 100 && candidate < 600) {
      return candidate;
    }
  }
  const msg = typeof err.message === "string" ? err.message : "";
  const match = msg.match(/\b(401|403|404|429|500|502|503|504|529)\b/);
  return match ? Number(match[1]) : undefined;
}

function readHeader(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== "object") return undefined;
  const lower = name.toLowerCase();
  if ("get" in headers && typeof (headers as { get: unknown }).get === "function") {
    const val = (headers as { get: (k: string) => string | null }).get(lower);
    return val ?? undefined;
  }
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (k.toLowerCase() === lower && typeof v === "string") {
      return v;
    }
  }
  return undefined;
}

export function extractRetryAfterSeconds(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const err = error as ErrorLike;

  const headerVal =
    readHeader(err.headers, "retry-after") ??
    readHeader(err.response?.headers, "retry-after");
  if (headerVal) {
    const numeric = Number(headerVal);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.ceil(numeric);
    }
  }

  const msg = typeof err.message === "string" ? err.message : "";
  const minSecMatch = msg.match(/try again in\s+(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (minSecMatch) {
    const mins = minSecMatch[1] ? Number(minSecMatch[1]) : 0;
    const secs = Number(minSecMatch[2]);
    if (Number.isFinite(mins) && Number.isFinite(secs)) {
      return Math.max(1, Math.ceil(mins * 60 + secs));
    }
  }

  const msMatch = msg.match(/try again in\s+(\d+(?:\.\d+)?)ms/i);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (Number.isFinite(ms)) {
      return Math.max(1, Math.ceil(ms / 1000));
    }
  }

  return undefined;
}

export function classifyLlmError(error: unknown): ClassifiedLlmError {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Model execution failed.";

  const errObj = (error && typeof error === "object" ? error : {}) as ErrorLike;
  const status = extractStatus(errObj);
  const codeField = String(
    errObj.code ?? errObj.error?.code ?? errObj.type ?? errObj.error?.type ?? ""
  ).toLowerCase();
  const lowerMsg = rawMessage.toLowerCase();

  if (lowerMsg.includes("tool calling") && lowerMsg.includes("not supported")) {
    return {
      code: "unknown",
      status,
      retryable: false,
      userMessage:
        "This model can't call tools. Pick another one in Settings, or remove the node's tools.",
      rawMessage,
    };
  }

  if (
    status === 404 ||
    codeField.includes("model_not_found") ||
    lowerMsg.includes("model_not_found") ||
    lowerMsg.includes("does not exist or you do not have access")
  ) {
    return {
      code: "model_not_found",
      status: status ?? 404,
      retryable: false,
      userMessage:
        "This model isn't available on your account. Pick another one in Settings.",
      rawMessage,
    };
  }

  if (
    status === 401 ||
    codeField.includes("invalid_api_key") ||
    lowerMsg.includes("invalid api key") ||
    lowerMsg.includes("incorrect api key") ||
    lowerMsg.includes("authentication") ||
    lowerMsg.includes("unauthorized")
  ) {
    return {
      code: "unauthorized",
      status: status ?? 401,
      retryable: false,
      userMessage:
        "Invalid or missing API key (401). Check your credential or server environment key in Settings.",
      rawMessage,
    };
  }

  if (
    status === 429 ||
    codeField.includes("rate_limit") ||
    lowerMsg.includes("rate limit") ||
    lowerMsg.includes("too many requests")
  ) {
    const retryAfterSeconds = extractRetryAfterSeconds(error);
    return {
      code: "rate_limit",
      status: 429,
      retryAfterSeconds,
      retryable: true,
      userMessage: retryAfterSeconds
        ? `Provider rate limit reached (429). Try again in ${retryAfterSeconds}s.`
        : "Provider rate limit reached (429). Please wait a moment and retry.",
      rawMessage,
    };
  }

  if (
    status === 504 ||
    errObj.name === "AbortError" ||
    errObj.name === "TimeoutError" ||
    codeField === "etimedout" ||
    lowerMsg.includes("timed out") ||
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("aborted")
  ) {
    return {
      code: "timeout",
      status,
      retryable: true,
      userMessage:
        "The model request timed out before finishing. Click Retry to try again.",
      rawMessage,
    };
  }

  if (
    (status !== undefined && status >= 500 && status < 600) ||
    lowerMsg.includes("internal server error") ||
    lowerMsg.includes("bad gateway") ||
    lowerMsg.includes("service unavailable") ||
    lowerMsg.includes("overloaded")
  ) {
    return {
      code: "server_error",
      status,
      retryable: true,
      userMessage: `The model provider returned a temporary server error (${status ?? "5xx"}). Click Retry to try again.`,
      rawMessage,
    };
  }

  return {
    code: "unknown",
    status,
    retryable: false,
    userMessage: rawMessage,
    rawMessage,
  };
}
