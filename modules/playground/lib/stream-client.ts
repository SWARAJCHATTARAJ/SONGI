import type {
  CanvasNodeType,
  MessageNodeSegment,
  ToolEvent,
} from "@/modules/workflows/lib/schema";

export class RunHttpError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = "RunHttpError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type AgentStreamEvent =
  | { type: "meta"; conversationId: string }
  | {
      type: "node_start";
      nodeId: string;
      label: string;
      nodeType: CanvasNodeType;
    }
  | { type: "node_end"; nodeId: string; label: string }
  | { type: "token"; nodeId: string; nodeName: string; delta: string }
  | { type: "tool_start"; event: ToolEvent }
  | { type: "tool_end"; event: ToolEvent }
  | {
      type: "interrupt";
      conversationId: string;
      threadId: string;
      nodeId: string;
      label: string;
      prompt: string;
    }
  | {
      type: "done";
      conversationId: string;
      messageId: string;
      content: string;
      toolEvents: ToolEvent[];
      nodeSegments: MessageNodeSegment[];
    }
  | {
      type: "error";
      error: string;
      code?: string;
      retryable?: boolean;
      retryAfterSeconds?: number;
    };

export async function streamAgentRun(params: {
  agentId: string;
  message?: string;
  conversationId?: string;
  resume?: { threadId: string; approved: boolean };
  signal?: AbortSignal;
  onEvent: (event: AgentStreamEvent) => void;
}): Promise<void> {
  const payload = params.resume
    ? {
        conversationId: params.conversationId,
        resume: params.resume,
      }
    : {
        message: params.message,
        conversationId: params.conversationId,
      };

  const response = await fetch(`/api/agents/${params.agentId}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    let retryAfterSeconds: number | undefined;
    try {
      const json = (await response.json()) as {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (json.error) errorMessage = json.error;
      if (typeof json.retryAfterSeconds === "number") {
        retryAfterSeconds = json.retryAfterSeconds;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new RunHttpError(errorMessage, response.status, retryAfterSeconds);
  }

  if (!response.body) {
    throw new Error("Response stream is empty.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      for (const line of frame.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        const jsonText = line.slice(6).trim();
        if (!jsonText) continue;
        try {
          const event = JSON.parse(jsonText) as AgentStreamEvent;
          params.onEvent(event);
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  }
}
