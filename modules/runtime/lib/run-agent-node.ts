import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { resolveLlmApiKeyFromCredential } from "@/modules/credentials/lib/resolve";
import { buildToolsForAgent } from "@/modules/tools/lib/registry";
import { trimToolOutput } from "@/modules/tools/lib/safe-fetch";
import {
  evaluateTemplate,
  type ExpressionScope,
} from "@/modules/workflows/lib/expressions";
import type {
  AgentNodeData,
  CanvasNodeType,
  MessageNodeSegment,
  ToolEvent,
} from "@/modules/workflows/lib/schema";
import { resolveRuntimeModel } from "./list-models";
import { createChatModel } from "./llm-factory";
import { withProviderExecution } from "./provider-limiter";

export type StreamEmitter = (
  event:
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
) => void;

export type TokenTracker = {
  usedTokens: number;
  maxTokens?: number;
};

export function addTokensAndCheckCap(
  tracker: TokenTracker | undefined,
  deltaTokens: number
): void {
  if (!tracker) return;
  tracker.usedTokens += Math.max(0, deltaTokens);
  if (
    tracker.maxTokens !== undefined &&
    tracker.usedTokens > tracker.maxTokens
  ) {
    throw new Error(
      `Workflow stopped after reaching the per-run cap of ${tracker.maxTokens} tokens.`
    );
  }
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function extractTextContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const obj = part as Record<string, unknown>;
          const partType = typeof obj.type === "string" ? obj.type.toLowerCase() : "";
          if (
            partType === "thinking" ||
            partType === "reasoning" ||
            partType === "redacted_thinking"
          ) {
            return "";
          }
          if (partType === "text" && typeof obj.text === "string") {
            return obj.text;
          }
        }
        return "";
      })
      .join("");
  }
  return "";
}

export function formatToolResult(raw: unknown): string {
  if (typeof raw === "string") return trimToolOutput(raw);
  try {
    return trimToolOutput(JSON.stringify(raw));
  } catch {
    return trimToolOutput(String(raw));
  }
}

export async function prepareMemoryMessages(params: {
  messages: BaseMessage[];
  data: AgentNodeData;
  summarize?: (text: string) => Promise<string>;
}): Promise<BaseMessage[]> {
  const mode =
    params.data.memoryMode ?? (params.data.memoryEnabled ? "last_n" : "none");
  const windowSize = Math.max(2, Math.min(50, params.data.memoryWindowSize ?? 10));

  const memoryMsgs = params.messages.filter(
    (m) => Boolean(m.additional_kwargs?.fromMemory)
  );
  const currentMsgs = params.messages.filter(
    (m) => !m.additional_kwargs?.fromMemory
  );

  if (mode === "none") {
    return currentMsgs.length > 0 ? currentMsgs : params.messages.slice(-1);
  }

  if (mode === "last_n") {
    const trimmed = memoryMsgs.slice(-windowSize);
    return [...trimmed, ...currentMsgs];
  }

  // mode === "summary"
  if (memoryMsgs.length <= windowSize) {
    return [...memoryMsgs, ...currentMsgs];
  }

  const keepRecentCount = Math.min(4, Math.max(2, Math.floor(windowSize / 2)));
  const older = memoryMsgs.slice(0, memoryMsgs.length - keepRecentCount);
  const recent = memoryMsgs.slice(-keepRecentCount);

  const transcript = older
    .map((m) => {
      const role = m.getType() === "ai" ? "Assistant" : "User";
      return `${role}: ${extractTextContent(m.content).slice(0, 400)}`;
    })
    .join("\n");

  let summaryText = "";
  if (params.summarize) {
    try {
      summaryText = (await params.summarize(transcript)).trim();
    } catch {
      summaryText = "";
    }
  }
  if (!summaryText) {
    summaryText = transcript.slice(0, 1200);
  }

  return [
    new SystemMessage(`Earlier conversation summary:\n${summaryText}`),
    ...recent,
    ...currentMsgs,
  ];
}

export async function runAgentNode(params: {
  nodeId: string;
  data: AgentNodeData;
  messages: BaseMessage[];
  userId: string;
  signal?: AbortSignal;
  emit?: StreamEmitter;
  collectedToolEvents: ToolEvent[];
  collectedSegments?: MessageNodeSegment[];
  modelFactory?: typeof createChatModel;
  resolveModelFn?: typeof resolveRuntimeModel;
  tokenTracker?: TokenTracker;
  expressionScope?: ExpressionScope;
}): Promise<{ aiMessage: AIMessage; text: string; tokensUsed: number }> {
  const {
    nodeId,
    data,
    messages,
    userId,
    signal,
    emit,
    collectedToolEvents,
    collectedSegments,
    modelFactory = createChatModel,
    resolveModelFn,
    tokenTracker,
    expressionScope,
  } = params;

  const startTokens = tokenTracker?.usedTokens ?? 0;

  const apiKeyOverride = data.credentialId
    ? await resolveLlmApiKeyFromCredential({
        credentialId: data.credentialId,
        userId,
      })
    : undefined;

  const shouldResolveModel =
    Boolean(resolveModelFn) || modelFactory === createChatModel;
  const resolvedModel = shouldResolveModel
    ? await (resolveModelFn ?? resolveRuntimeModel)({
        provider: data.provider,
        modelId: data.modelId,
        apiKeyOverride,
        preferSmallModel: data.preferSmallModel,
      })
    : { modelId: data.modelId };

  const chatModel = modelFactory({
    provider: data.provider,
    modelId: resolvedModel.modelId,
    apiKeyOverride,
  });

  const tools: StructuredToolInterface[] = buildToolsForAgent(data.tools, {
    userId,
    githubConfig: data.github,
  });
  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const runnable =
    tools.length > 0 && chatModel.bindTools
      ? chatModel.bindTools(tools)
      : chatModel;

  const rawInstructions = data.instructions || "You are a helpful assistant.";
  const resolvedInstructions = expressionScope
    ? evaluateTemplate(rawInstructions, expressionScope)
    : rawInstructions;

  const memoryPrepared = await prepareMemoryMessages({
    messages,
    data,
    summarize: async (transcript) => {
      const res = await withProviderExecution(
        data.provider,
        () =>
          chatModel.invoke(
            [
              new SystemMessage(
                "Summarize this earlier conversation briefly in 3-5 factual bullet points."
              ),
              new HumanMessage(transcript),
            ],
            { signal }
          ),
        { signal }
      );
      return extractTextContent(res.content);
    },
  });

  const workingMessages: BaseMessage[] = [
    new SystemMessage(resolvedInstructions),
    ...memoryPrepared,
  ];

  let toolCallsExecuted = 0;
  let finalText = "";
  let localTokens = 0;

  for (let iteration = 0; iteration <= data.maxToolCalls; iteration++) {
    if (signal?.aborted) {
      throw new Error("Agent execution timed out.");
    }

    const inputTokenEstimate = workingMessages.reduce(
      (sum, m) => sum + estimateTokens(extractTextContent(m.content)),
      0
    );
    localTokens += inputTokenEstimate;
    addTokensAndCheckCap(tokenTracker, inputTokenEstimate);

    let assembled: AIMessageChunk | null = null;
    let turnText = "";
    let emittedAny = false;

    const streamTurn = async () => {
      assembled = null;
      turnText = "";
      const stream = await runnable.stream(workingMessages, { signal });
      for await (const chunk of stream) {
        if (signal?.aborted) {
          throw new Error("Agent execution timed out.");
        }

        assembled = assembled ? assembled.concat(chunk) : chunk;
        const delta = extractTextContent(chunk.content);
        if (delta) {
          emittedAny = true;
          turnText += delta;
          const deltaEst = Math.max(1, estimateTokens(delta));
          localTokens += deltaEst;
          addTokensAndCheckCap(tokenTracker, deltaEst);
          emit?.({
            type: "token",
            nodeId,
            nodeName: data.label,
            delta,
          });
        }
      }
    };

    await withProviderExecution(
      data.provider,
      async () => {
        if (emittedAny) {
          throw new Error("Stream interrupted after partial output.");
        }
        await streamTurn();
      },
      { signal }
    );

    const assembledChunk = assembled as AIMessageChunk | null;
    const toolCalls = assembledChunk?.tool_calls ?? [];
    const safeContent = turnText || extractTextContent(assembledChunk?.content);
    const aiMsg = new AIMessage({
      content: safeContent,
      tool_calls: toolCalls,
    });
    workingMessages.push(aiMsg);

    if (toolCalls.length === 0) {
      finalText = safeContent;
      collectedSegments?.push({
        nodeId,
        nodeName: data.label,
        content: finalText,
      });
      return {
        aiMessage: new AIMessage(finalText),
        text: finalText,
        tokensUsed: tokenTracker
          ? tokenTracker.usedTokens - startTokens
          : localTokens,
      };
    }

    if (toolCallsExecuted >= data.maxToolCalls) {
      finalText =
        turnText ||
        "Reached the configured maximum number of tool calls before completing.";
      collectedSegments?.push({
        nodeId,
        nodeName: data.label,
        content: finalText,
      });
      return {
        aiMessage: new AIMessage(finalText),
        text: finalText,
        tokensUsed: tokenTracker
          ? tokenTracker.usedTokens - startTokens
          : localTokens,
      };
    }

    for (const call of toolCalls) {
      if (toolCallsExecuted >= data.maxToolCalls) {
        break;
      }
      toolCallsExecuted++;

      const callId =
        call.id ?? `${nodeId}-${call.name}-${toolCallsExecuted}`;
      const startedAt = new Date();
      const runningEvent: ToolEvent = {
        id: callId,
        nodeId,
        nodeName: data.label,
        toolName: call.name,
        status: "running",
        input: call.args,
        startedAt: startedAt.toISOString(),
      };
      emit?.({ type: "tool_start", event: runningEvent });

      const matchedTool = toolMap.get(call.name);
      let outputStr = "";
      let status: "completed" | "error" = "completed";
      let errorMsg: string | undefined;

      if (!matchedTool) {
        status = "error";
        errorMsg = `Tool "${call.name}" is not enabled on this agent.`;
        outputStr = errorMsg;
      } else {
        try {
          const result = await matchedTool.invoke(call.args, { signal });
          outputStr = formatToolResult(result);
          if (/error:/i.test(outputStr.slice(0, 60))) {
            status = "error";
            errorMsg = outputStr;
          }
        } catch (error) {
          status = "error";
          errorMsg =
            error instanceof Error ? error.message : "Tool execution failed.";
          outputStr = trimToolOutput(`Tool error: ${errorMsg}`);
        }
      }

      const trimmedForModel = trimToolOutput(outputStr);
      const finishedAt = new Date();
      const completedEvent: ToolEvent = {
        ...runningEvent,
        status,
        output: trimmedForModel,
        error: errorMsg,
        finishedAt: finishedAt.toISOString(),
        durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
      };
      collectedToolEvents.push(completedEvent);
      emit?.({ type: "tool_end", event: completedEvent });

      workingMessages.push(
        new ToolMessage({
          tool_call_id: callId,
          name: call.name,
          content: trimmedForModel,
        })
      );
    }
  }

  collectedSegments?.push({
    nodeId,
    nodeName: data.label,
    content: finalText,
  });
  return {
    aiMessage: new AIMessage(finalText),
    text: finalText,
    tokensUsed: tokenTracker
      ? tokenTracker.usedTokens - startTokens
      : localTokens,
  };
}
