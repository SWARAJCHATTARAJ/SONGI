import {
  AIMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { Command, type BaseCheckpointSaver } from "@langchain/langgraph";
import { getEnv } from "@/lib/env";
import type {
  CanvasState,
  MessageNodeSegment,
  ToolEvent,
} from "@/modules/workflows/lib/schema";
import { PrismaCheckpointSaver } from "./checkpointer";
import { compileWorkflowGraph } from "./compile-workflow";
import type { StreamEmitter } from "./run-agent-node";
import { validateCanvasGraph } from "./validate-graph";

export type HistoryMessage = {
  role: string;
  content: string;
};

export type WorkflowInterruptInfo = {
  threadId: string;
  nodeId: string;
  label: string;
  prompt: string;
};

export type RunWorkflowResult = {
  content: string;
  toolEvents: ToolEvent[];
  nodeSegments: MessageNodeSegment[];
  interrupted?: WorkflowInterruptInfo;
};

function toLangChainMessages(history: HistoryMessage[]): BaseMessage[] {
  return history.map((msg) =>
    msg.role === "assistant"
      ? new AIMessage(msg.content)
      : new HumanMessage(msg.content)
  );
}

type InterruptEntry = {
  value?: {
    nodeId?: string;
    label?: string;
    prompt?: string;
  };
};

function extractInterrupt(
  finalState: Record<string, unknown>,
  threadId: string
): WorkflowInterruptInfo | undefined {
  const raw = finalState["__interrupt__"];
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const first = raw[0] as InterruptEntry;
  return {
    threadId,
    nodeId: first?.value?.nodeId ?? "approval",
    label: first?.value?.label ?? "Approval",
    prompt: first?.value?.prompt ?? "Approve continuing this workflow?",
  };
}

export async function runAgentWorkflow(params: {
  canvas: CanvasState;
  userId: string;
  userMessage?: string;
  history: HistoryMessage[];
  threadId?: string;
  resume?: { threadId: string; approved: boolean };
  emit?: StreamEmitter;
  checkpointer?: BaseCheckpointSaver;
  maxNodeExecutions?: number;
  maxTokens?: number;
  maxWallTimeMs?: number;
}): Promise<RunWorkflowResult> {
  const env = getEnv();
  const {
    canvas,
    userId,
    userMessage = "",
    history,
    threadId,
    resume,
    emit,
    checkpointer,
    maxNodeExecutions = env.RUN_MAX_NODE_EXECUTIONS,
    maxTokens = env.RUN_MAX_TOKENS,
    maxWallTimeMs = env.RUN_MAX_WALL_TIME_MS,
  } = params;

  const validation = validateCanvasGraph(canvas);
  if (!validation.valid) {
    throw new Error(`Invalid agent workflow: ${validation.errors.join(" ")}`);
  }

  const firstAgent = canvas.nodes.find((n) => n.type === "agent");
  const memoryEnabled =
    firstAgent?.type === "agent" ? firstAgent.data.memoryEnabled : false;
  const baseTimeoutMs =
    firstAgent?.type === "agent" ? firstAgent.data.timeoutMs : 60000;
  const timeoutMs = Math.min(maxWallTimeMs, Math.max(baseTimeoutMs, 10000));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const collectedToolEvents: ToolEvent[] = [];
  const collectedSegments: MessageNodeSegment[] = [];

  const activeThreadId =
    resume?.threadId ?? threadId ?? `thread-${Date.now().toString(36)}`;
  const resolvedCheckpointer =
    checkpointer ??
    (validation.hasApprovalNode ? new PrismaCheckpointSaver() : undefined);

  try {
    const compiled = compileWorkflowGraph(canvas, {
      userId,
      signal: controller.signal,
      emit,
      collectedToolEvents,
      collectedSegments,
      checkpointer: resolvedCheckpointer,
      maxNodeExecutions,
      maxTokens,
    });

    const invokeConfig = {
      signal: controller.signal,
      recursionLimit: validation.recommendedRecursionLimit,
      ...(resolvedCheckpointer
        ? { configurable: { thread_id: activeThreadId } }
        : {}),
    };

    const rawFinalState = resume
      ? await compiled.invoke(
          new Command({ resume: { approved: resume.approved } }),
          invokeConfig
        )
      : await compiled.invoke(
          {
            messages: [
              ...(memoryEnabled ? toLangChainMessages(history.slice(-20)) : []),
              new HumanMessage(userMessage),
            ],
            lastOutput: "",
            outputs: {},
            loopCounts: {},
            supervisorSteps: {},
            routeDecisions: {},
            approvalDecisions: {},
            nodeExecutions: 0,
          },
          invokeConfig
        );

    const interrupted = extractInterrupt(
      rawFinalState as unknown as Record<string, unknown>,
      activeThreadId
    );

    const content =
      collectedSegments.length > 1
        ? collectedSegments
            .map((seg) => `**${seg.nodeName}**\n${seg.content}`)
            .join("\n\n")
        : rawFinalState.lastOutput ||
          (() => {
            const last = rawFinalState.messages.at(-1);
            return typeof last?.content === "string" ? last.content : "";
          })();

    return {
      content,
      toolEvents: collectedToolEvents,
      nodeSegments: collectedSegments,
      interrupted,
    };
  } finally {
    clearTimeout(timer);
  }
}
