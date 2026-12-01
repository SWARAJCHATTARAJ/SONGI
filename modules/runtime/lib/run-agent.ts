import {
  AIMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import type { CanvasState, ToolEvent } from "@/modules/workflows/lib/schema";
import { compileWorkflowGraph } from "./compile-workflow";
import type { StreamEmitter } from "./run-agent-node";

export type HistoryMessage = {
  role: string;
  content: string;
};

function toLangChainMessages(history: HistoryMessage[]): BaseMessage[] {
  return history.map((msg) =>
    msg.role === "assistant"
      ? new AIMessage(msg.content)
      : new HumanMessage(msg.content)
  );
}

export async function runAgentWorkflow(params: {
  canvas: CanvasState;
  userId: string;
  userMessage: string;
  history: HistoryMessage[];
  emit?: StreamEmitter;
}): Promise<{ content: string; toolEvents: ToolEvent[] }> {
  const { canvas, userId, userMessage, history, emit } = params;

  const firstAgent = canvas.nodes.find((n) => n.type === "agent");
  const memoryEnabled =
    firstAgent?.type === "agent" ? firstAgent.data.memoryEnabled : false;
  const timeoutMs =
    firstAgent?.type === "agent" ? firstAgent.data.timeoutMs : 60000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const collectedToolEvents: ToolEvent[] = [];

  try {
    const compiled = compileWorkflowGraph(canvas, {
      userId,
      signal: controller.signal,
      emit,
      collectedToolEvents,
    });

    const initialMessages: BaseMessage[] = [
      ...(memoryEnabled ? toLangChainMessages(history.slice(-20)) : []),
      new HumanMessage(userMessage),
    ];

    const finalState = await compiled.invoke(
      { messages: initialMessages, lastOutput: "" },
      { signal: controller.signal }
    );

    const content =
      finalState.lastOutput ||
      (() => {
        const last = finalState.messages.at(-1);
        return typeof last?.content === "string" ? last.content : "";
      })();

    return {
      content,
      toolEvents: collectedToolEvents,
    };
  } finally {
    clearTimeout(timer);
  }
}
