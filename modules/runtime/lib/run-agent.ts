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
import {
  extractTextContent,
  type StreamEmitter,
} from "./run-agent-node";
import {
  createRunRecord,
  finalizeRunRecord,
  recordNodeRun,
  type NodeRunInputRecord,
} from "./run-history";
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
  runId?: string;
  content: string;
  toolEvents: ToolEvent[];
  nodeSegments: MessageNodeSegment[];
  interrupted?: WorkflowInterruptInfo;
};

function toLangChainMessages(history: HistoryMessage[]): BaseMessage[] {
  return history.map((msg) => {
    const kwargs = { additional_kwargs: { fromMemory: true } };
    return msg.role === "assistant"
      ? new AIMessage({ content: msg.content, ...kwargs })
      : new HumanMessage({ content: msg.content, ...kwargs });
  });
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
  agentId?: string;
  canvas: CanvasState;
  userId: string;
  userMessage?: string;
  history: HistoryMessage[];
  triggerType?: "chat" | "webhook" | "schedule";
  triggerPayload?: unknown;
  threadId?: string;
  resume?: { threadId: string; approved: boolean };
  emit?: StreamEmitter;
  checkpointer?: BaseCheckpointSaver;
  maxNodeExecutions?: number;
  maxTokens?: number;
  maxWallTimeMs?: number;
  existingRunId?: string;
  /** Aborts the run when the caller gives up, e.g. the chat Stop button. */
  signal?: AbortSignal;
}): Promise<RunWorkflowResult> {
  const env = getEnv();
  const {
    agentId,
    canvas,
    userId,
    userMessage = "",
    history,
    triggerType = "chat",
    triggerPayload = {},
    threadId,
    resume,
    emit,
    checkpointer,
    maxNodeExecutions = env.RUN_MAX_NODE_EXECUTIONS,
    maxTokens = env.RUN_MAX_TOKENS,
    maxWallTimeMs = env.RUN_MAX_WALL_TIME_MS,
    existingRunId,
  } = params;

  const validation = validateCanvasGraph(canvas);
  if (!validation.valid) {
    throw new Error(`Invalid agent workflow: ${validation.errors.join(" ")}`);
  }

  const firstAgent = canvas.nodes.find((n) => n.type === "agent");
  const hasAnyMemory = canvas.nodes.some(
    (n) =>
      n.type === "agent" &&
      (n.data.memoryMode
        ? n.data.memoryMode !== "none"
        : n.data.memoryEnabled)
  );
  const baseTimeoutMs =
    firstAgent?.type === "agent" ? firstAgent.data.timeoutMs : 60000;
  const timeoutMs = Math.min(maxWallTimeMs, Math.max(baseTimeoutMs, 10000));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (params.signal?.aborted) abort();
  params.signal?.addEventListener("abort", abort, { once: true });
  const collectedToolEvents: ToolEvent[] = [];
  const collectedSegments: MessageNodeSegment[] = [];
  const collectedNodeRuns: NodeRunInputRecord[] = [];

  const activeThreadId =
    resume?.threadId ?? threadId ?? `thread-${Date.now().toString(36)}`;
  const resolvedCheckpointer =
    checkpointer ??
    (validation.hasApprovalNode ? new PrismaCheckpointSaver() : undefined);

  let runId = existingRunId;
  if (!runId && agentId) {
    runId = await createRunRecord({
      agentId,
      userId,
      triggerType,
      input:
        triggerType === "chat"
          ? resume
            ? { approved: resume.approved }
            : userMessage
          : triggerPayload,
    });
  }

  try {
    const compiled = compileWorkflowGraph(canvas, {
      userId,
      signal: controller.signal,
      emit,
      collectedToolEvents,
      collectedSegments,
      collectedNodeRuns,
      onNodeRun: runId
        ? async (entry) => {
            await recordNodeRun({ runId: runId!, entry });
          }
        : undefined,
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

    const initialInputText =
      userMessage ||
      (typeof triggerPayload === "string"
        ? triggerPayload
        : JSON.stringify(triggerPayload ?? {}));

    const rawFinalState = resume
      ? await compiled.invoke(
          new Command({ resume: { approved: resume.approved } }),
          invokeConfig
        )
      : await compiled.invoke(
          {
            messages: [
              ...(hasAnyMemory ? toLangChainMessages(history.slice(-50)) : []),
              new HumanMessage(initialInputText),
            ],
            lastOutput: "",
            outputs: {},
            trigger: { type: triggerType, payload: triggerPayload },
            error: "",
            item: null,
            knowledge: { chunks: [], sources: [], context: "" },
            loopCounts: {},
            forEachStates: {},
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
            return last ? extractTextContent(last.content) : "";
          })();

    const totalTokens = collectedNodeRuns.reduce(
      (sum, nr) => sum + (nr.tokens ?? 0),
      0
    );

    if (runId) {
      await finalizeRunRecord({
        runId,
        status: interrupted ? "waiting_approval" : "completed",
        output: content,
        tokens: totalTokens,
      });
    }

    return {
      runId,
      content,
      toolEvents: collectedToolEvents,
      nodeSegments: collectedSegments,
      interrupted,
    };
  } catch (error) {
    if (runId) {
      const msg =
        error instanceof Error ? error.message : "Workflow execution failed";
      const totalTokens = collectedNodeRuns.reduce(
        (sum, nr) => sum + (nr.tokens ?? 0),
        0
      );
      await finalizeRunRecord({
        runId,
        status: params.signal?.aborted ? "cancelled" : "failed",
        output: "",
        error: params.signal?.aborted ? "Stopped by user" : msg,
        tokens: totalTokens,
      }).catch(() => undefined);
    }
    throw error;
  } finally {
    params.signal?.removeEventListener("abort", abort);
    clearTimeout(timer);
  }
}
