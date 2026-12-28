import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import {
  Annotation,
  type BaseCheckpointSaver,
  END,
  interrupt,
  isGraphInterrupt,
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { z } from "zod";
import { searchKnowledgeBase } from "@/modules/knowledge/lib/search";
import { buildToolsForAgent } from "@/modules/tools/lib/registry";
import {
  evaluateTemplate,
  evaluateTemplateValue,
  type ExpressionScope,
} from "@/modules/workflows/lib/expressions";
import type {
  CanvasNode,
  CanvasState,
  LlmProvider,
  MessageNodeSegment,
  RouterNodeData,
  ToolEvent,
} from "@/modules/workflows/lib/schema";
import {
  executeEmailNode,
  executeHttpRequestNode,
  executeSheetsNode,
  executeSlackNode,
  resolveForEachItems,
  type AppExecutorDeps,
} from "./app-executors";
import { resolveRuntimeModel } from "./list-models";
import { createChatModel } from "./llm-factory";
import { withProviderExecution } from "./provider-limiter";
import {
  addTokensAndCheckCap,
  estimateTokens,
  extractTextContent,
  formatToolResult,
  runAgentNode,
  type StreamEmitter,
  type TokenTracker,
} from "./run-agent-node";
import type { NodeRunInputRecord } from "./run-history";
import { validateCanvasGraph } from "./validate-graph";

export const WorkflowStateAnnotation = Annotation.Root({
  messages: MessagesAnnotation.spec.messages,
  lastOutput: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  outputs: Annotation<Record<string, string>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  trigger: Annotation<{ type: string; payload: unknown }>({
    reducer: (_, next) => next,
    default: () => ({ type: "chat", payload: {} }),
  }),
  error: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  item: Annotation<unknown>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  knowledge: Annotation<unknown>({
    reducer: (_, next) => next,
    default: () => ({ chunks: [], sources: [], context: "" }),
  }),
  loopCounts: Annotation<Record<string, number>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  forEachStates: Annotation<
    Record<string, { items: unknown[]; index: number; outputs: string[] }>
  >({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  supervisorSteps: Annotation<Record<string, number>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  routeDecisions: Annotation<Record<string, string>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  approvalDecisions: Annotation<Record<string, "approved" | "rejected">>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  nodeExecutions: Annotation<number>({
    reducer: (prev, next) => prev + next,
    default: () => 0,
  }),
});

export type WorkflowState = typeof WorkflowStateAnnotation.State;

export type CompileWorkflowContext = {
  userId: string;
  signal?: AbortSignal;
  emit?: StreamEmitter;
  collectedToolEvents: ToolEvent[];
  collectedSegments?: MessageNodeSegment[];
  collectedNodeRuns?: NodeRunInputRecord[];
  onNodeRun?: (entry: NodeRunInputRecord) => Promise<void> | void;
  checkpointer?: BaseCheckpointSaver;
  modelFactory?: typeof createChatModel;
  appExecutors?: AppExecutorDeps;
  knowledgeSearchFn?: typeof searchKnowledgeBase;
  maxNodeExecutions?: number;
  maxTokens?: number;
};

function getLastUserText(messages: BaseMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg instanceof HumanMessage || msg.getType() === "human") {
      return extractTextContent(msg.content);
    }
  }
  return "";
}

function buildExpressionScope(state: WorkflowState): ExpressionScope {
  return {
    input: getLastUserText(state.messages as BaseMessage[]),
    lastOutput: state.lastOutput,
    outputs: state.outputs,
    trigger: state.trigger,
    error: state.error,
    item: state.item,
    knowledge: state.knowledge,
  };
}

function matchRuleCondition(condition: string, text: string): boolean {
  const trimmed = condition.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith("/") && trimmed.lastIndexOf("/") > 0) {
    const lastSlash = trimmed.lastIndexOf("/");
    const pattern = trimmed.slice(1, lastSlash);
    const flags = trimmed.slice(lastSlash + 1) || "i";
    try {
      const regex = new RegExp(pattern, flags);
      return regex.test(text);
    } catch {
      return false;
    }
  }

  const lowerText = text.toLowerCase();
  const terms = trimmed
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  return terms.some((term) => lowerText.includes(term));
}

async function runStructuredDecision<T extends z.ZodTypeAny>(params: {
  modelFactory: typeof createChatModel;
  provider: LlmProvider;
  modelId: string;
  schema: T;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
}): Promise<z.infer<T> | null> {
  const resolved =
    params.modelFactory === createChatModel
      ? await resolveRuntimeModel({
          provider: params.provider,
          modelId: params.modelId,
        })
      : { modelId: params.modelId };

  const model = params.modelFactory({
    provider: params.provider,
    modelId: resolved.modelId,
    temperature: 0,
  });

  const messages = [
    new SystemMessage(params.systemPrompt),
    new HumanMessage(params.userPrompt),
  ];

  if (model.withStructuredOutput) {
    try {
      const structured = model.withStructuredOutput(params.schema);
      const res = await withProviderExecution(
        params.provider,
        () => structured.invoke(messages, { signal: params.signal }),
        { signal: params.signal }
      );
      const parsed = params.schema.safeParse(res);
      if (parsed.success) return parsed.data;
    } catch {
      // Fall back to plain JSON prompt parsing
    }
  }

  try {
    const raw = await withProviderExecution(
      params.provider,
      () =>
        model.invoke(
          [
            new SystemMessage(
              `${params.systemPrompt}\nRespond ONLY with valid JSON matching the schema.`
            ),
            new HumanMessage(params.userPrompt),
          ],
          { signal: params.signal }
        ),
      { signal: params.signal }
    );
    const text = extractTextContent(raw.content).trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = params.schema.safeParse(JSON.parse(jsonMatch[0]));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function resolveRouterBranch(params: {
  data: RouterNodeData;
  text: string;
  scope: ExpressionScope;
  modelFactory: typeof createChatModel;
  signal?: AbortSignal;
}): Promise<string> {
  const { data, text, scope, modelFactory, signal } = params;

  if (data.mode === "rule") {
    for (const route of data.routes) {
      if (matchRuleCondition(route.condition, text)) {
        return route.id;
      }
    }
    return "default";
  }

  const branchNames: [string, ...string[]] = [
    "default",
    ...data.routes.map((r) => r.label),
  ];
  const decisionSchema = z.object({
    branch: z.enum(branchNames),
    reason: z.string().default(""),
  });

  const branchDescriptions = data.routes
    .map((r) => `- "${r.label}"${r.condition ? `: ${r.condition}` : ""}`)
    .join("\n");

  const resolvedInst = evaluateTemplate(data.instructions, scope);

  const decision = await runStructuredDecision({
    modelFactory,
    provider: data.provider,
    modelId: data.modelId,
    schema: decisionSchema,
    systemPrompt: `${resolvedInst}\nChoose exactly one branch:\n${branchDescriptions}\n- "default": fallback if none match`,
    userPrompt: text || "Route this input.",
    signal,
  });

  if (!decision || decision.branch === "default") {
    return "default";
  }

  const matched = data.routes.find(
    (r) => r.label.toLowerCase() === decision.branch.toLowerCase()
  );
  return matched?.id ?? "default";
}

function assertExecutionBudget(
  state: WorkflowState,
  maxNodeExecutions?: number
): void {
  if (
    maxNodeExecutions !== undefined &&
    state.nodeExecutions >= maxNodeExecutions
  ) {
    throw new Error(
      `Workflow stopped after reaching the per-run cap of ${maxNodeExecutions} node executions.`
    );
  }
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Execution aborted."));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Execution aborted."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function runWithTimeout<T>(
  fn: (nodeSignal: AbortSignal) => Promise<T>,
  timeoutMs: number | undefined,
  parentSignal?: AbortSignal
): Promise<T> {
  if (!timeoutMs && !parentSignal) {
    return fn(new AbortController().signal);
  }
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  parentSignal?.addEventListener("abort", onParentAbort, { once: true });
  const timer = timeoutMs
    ? setTimeout(() => controller.abort(), timeoutMs)
    : undefined;

  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        if (controller.signal.aborted) {
          reject(new Error(`Node timed out after ${timeoutMs}ms.`));
          return;
        }
        controller.signal.addEventListener(
          "abort",
          () => reject(new Error(`Node timed out after ${timeoutMs}ms.`)),
          { once: true }
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    parentSignal?.removeEventListener("abort", onParentAbort);
  }
}

export function compileWorkflowGraph(
  canvas: CanvasState,
  context: CompileWorkflowContext
) {
  const validation = validateCanvasGraph(canvas);
  if (!validation.valid) {
    throw new Error(`Invalid agent workflow: ${validation.errors.join(" ")}`);
  }

  const modelFactory = context.modelFactory ?? createChatModel;
  const maxExec = context.maxNodeExecutions;
  const tokenTracker: TokenTracker | undefined =
    context.maxTokens !== undefined
      ? { usedTokens: 0, maxTokens: context.maxTokens }
      : undefined;

  const nodeMap = new Map<string, CanvasNode>(
    canvas.nodes.map((n) => [n.id, n])
  );
  const supervisorWorkerMap = new Map<string, string[]>();
  const workerToSupervisor = new Map<string, string>();
  const errorBranchTargets = new Map<string, string>();

  for (const edge of canvas.edges) {
    const src = nodeMap.get(edge.source);
    if (src?.type === "supervisor" && edge.sourceHandle === "worker") {
      const list = supervisorWorkerMap.get(src.id) ?? [];
      list.push(edge.target);
      supervisorWorkerMap.set(src.id, list);
      workerToSupervisor.set(edge.target, src.id);
    }
    if (edge.sourceHandle === "error") {
      errorBranchTargets.set(edge.source, edge.target);
    }
  }

  let executionOrderCounter = 0;

  async function recordAndWrapNode(params: {
    node: CanvasNode;
    state: WorkflowState;
    retryCount?: number;
    retryBackoffMs?: number;
    timeoutMs?: number;
    inputPreview: unknown;
    fn: (nodeSignal: AbortSignal) => Promise<{
      update: Partial<typeof WorkflowStateAnnotation.Update>;
      outputPreview: unknown;
      tokensUsed?: number;
    }>;
  }): Promise<Partial<typeof WorkflowStateAnnotation.Update>> {
    const {
      node,
      state,
      retryCount = 0,
      retryBackoffMs = 500,
      timeoutMs,
      inputPreview,
      fn,
    } = params;

    assertExecutionBudget(state, maxExec);
    const order = ++executionOrderCounter;
    const startedAt = Date.now();
    context.emit?.({
      type: "node_start",
      nodeId: node.id,
      label: node.data.label,
      nodeType: node.type,
    });

    let lastError: unknown;
    for (let attempt = 0; attempt <= retryCount; attempt += 1) {
      if (attempt > 0) {
        const delay = retryBackoffMs * Math.pow(2, attempt - 1);
        await sleepWithAbort(delay, context.signal);
      }

      try {
        const result = await runWithTimeout(fn, timeoutMs, context.signal);
        const durationMs = Date.now() - startedAt;
        const nodeRunEntry: NodeRunInputRecord = {
          nodeId: node.id,
          nodeName: node.data.label,
          nodeType: node.type,
          status: "completed",
          input: inputPreview,
          output: result.outputPreview,
          durationMs,
          tokens: result.tokensUsed ?? 0,
          order,
        };
        context.collectedNodeRuns?.push(nodeRunEntry);
        await context.onNodeRun?.(nodeRunEntry);

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: node.data.label,
        });

        return {
          ...result.update,
          routeDecisions: {
            ...(result.update.routeDecisions ?? {}),
            ...(errorBranchTargets.has(node.id)
              ? { [`${node.id}:outcome`]: "ok" }
              : {}),
          },
          nodeExecutions: 1,
        };
      } catch (err) {
        if (isGraphInterrupt(err)) {
          throw err;
        }
        lastError = err;
      }
    }

    const errMsg =
      lastError instanceof Error ? lastError.message : "Node execution failed.";
    const durationMs = Date.now() - startedAt;
    const failedEntry: NodeRunInputRecord = {
      nodeId: node.id,
      nodeName: node.data.label,
      nodeType: node.type,
      status: "failed",
      input: inputPreview,
      output: "",
      error: errMsg,
      durationMs,
      tokens: 0,
      order,
    };
    context.collectedNodeRuns?.push(failedEntry);
    await context.onNodeRun?.(failedEntry);

    context.emit?.({
      type: "node_end",
      nodeId: node.id,
      label: node.data.label,
    });

    if (errorBranchTargets.has(node.id)) {
      return {
        error: errMsg,
        lastOutput: errMsg,
        outputs: { [node.id]: errMsg },
        routeDecisions: { [`${node.id}:outcome`]: "error" },
        nodeExecutions: 1,
      };
    }

    throw new Error(`Node "${node.data.label}" failed: ${errMsg}`);
  }

  const graph = new StateGraph<
    typeof WorkflowStateAnnotation.spec,
    typeof WorkflowStateAnnotation.State,
    typeof WorkflowStateAnnotation.Update,
    string
  >(WorkflowStateAnnotation);

  for (const node of canvas.nodes) {
    if (node.type === "start") {
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: getLastUserText(state.messages as BaseMessage[]),
          fn: async () => {
            const inputText = getLastUserText(state.messages as BaseMessage[]);
            return {
              update: { outputs: { [node.id]: inputText } },
              outputPreview: inputText,
            };
          },
        })
      );
    } else if (node.type === "trigger") {
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: state.trigger.payload,
          fn: async () => {
            const payloadStr =
              typeof state.trigger.payload === "string"
                ? state.trigger.payload
                : JSON.stringify(state.trigger.payload ?? {});
            return {
              update: {
                lastOutput: payloadStr,
                outputs: { [node.id]: payloadStr },
              },
              outputPreview: payloadStr,
            };
          },
        })
      );
    } else if (node.type === "end") {
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: state.lastOutput,
          fn: async () => ({
            update: { lastOutput: state.lastOutput },
            outputPreview: state.lastOutput,
          }),
        })
      );
    } else if (node.type === "agent") {
      const agentData = node.data;
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          retryCount: agentData.retryCount,
          retryBackoffMs: agentData.retryBackoffMs,
          timeoutMs: agentData.timeoutMs,
          inputPreview:
            state.lastOutput || getLastUserText(state.messages as BaseMessage[]),
          fn: async (nodeSignal) => {
            const result = await runAgentNode({
              nodeId: node.id,
              data: agentData,
              messages: state.messages as BaseMessage[],
              userId: context.userId,
              signal: nodeSignal,
              emit: context.emit,
              collectedToolEvents: context.collectedToolEvents,
              collectedSegments: context.collectedSegments,
              modelFactory,
              tokenTracker,
              expressionScope: buildExpressionScope(state),
            });

            return {
              update: {
                messages: [result.aiMessage],
                lastOutput: result.text,
                outputs: { [node.id]: result.text },
              },
              outputPreview: result.text,
              tokensUsed: result.tokensUsed,
            };
          },
        })
      );
    } else if (node.type === "router") {
      const routerData = node.data;
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview:
            state.lastOutput || getLastUserText(state.messages as BaseMessage[]),
          fn: async (nodeSignal) => {
            const currentCount = state.loopCounts[node.id] ?? 0;
            let chosen = "default";

            if (currentCount < routerData.maxIterations) {
              const textToRoute =
                state.lastOutput ||
                getLastUserText(state.messages as BaseMessage[]);
              chosen = await resolveRouterBranch({
                data: routerData,
                text: textToRoute,
                scope: buildExpressionScope(state),
                modelFactory,
                signal: nodeSignal,
              });
            }

            return {
              update: {
                routeDecisions: { [node.id]: chosen },
                loopCounts: { [node.id]: currentCount + 1 },
                outputs: { [node.id]: chosen },
              },
              outputPreview: chosen,
            };
          },
        })
      );
    } else if (node.type === "supervisor") {
      const supData = node.data;
      const workerIds = supervisorWorkerMap.get(node.id) ?? [];
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: getLastUserText(state.messages as BaseMessage[]),
          fn: async (nodeSignal) => {
            const currentStep = state.supervisorSteps[node.id] ?? 0;
            let nextTarget = "__done__";
            let directiveMessage: HumanMessage | null = null;

            if (currentStep < supData.maxSteps && workerIds.length > 0) {
              const workers = workerIds
                .map((wid) => nodeMap.get(wid))
                .filter(
                  (n): n is Extract<CanvasNode, { type: "agent" }> =>
                    n?.type === "agent"
                );

              const workerChoices: [string, ...string[]] = [
                "FINISH",
                ...workers.map((w) => w.data.label),
              ];

              const decisionSchema = z.object({
                next: z.enum(workerChoices),
                instruction: z.string().optional().default(""),
              });

              const workerRoster = workers
                .map((w) => `- ${w.data.label}: ${w.data.instructions}`)
                .join("\n");

              const outputsSummary = workers
                .map((w) =>
                  state.outputs[w.id]
                    ? `[${w.data.label} output]: ${state.outputs[w.id]}`
                    : ""
                )
                .filter(Boolean)
                .join("\n\n");

              const userTask = getLastUserText(state.messages as BaseMessage[]);
              const resolvedInst = evaluateTemplate(
                supData.instructions,
                buildExpressionScope(state)
              );

              const decision = await runStructuredDecision({
                modelFactory,
                provider: supData.provider,
                modelId: supData.modelId,
                schema: decisionSchema,
                systemPrompt: `${resolvedInst}\n\nAvailable workers:\n${workerRoster}\n\nChoose the next worker to act, or "FINISH" when the task is complete.`,
                userPrompt: `User task: ${userTask}\n\nCompleted work so far:\n${outputsSummary || "(none yet)"}\n\nSteps taken: ${currentStep}/${supData.maxSteps}`,
                signal: nodeSignal,
              });

              if (decision && decision.next !== "FINISH") {
                const matchedWorker = workers.find(
                  (w) =>
                    w.data.label.toLowerCase() === decision.next.toLowerCase()
                );
                if (matchedWorker) {
                  nextTarget = matchedWorker.id;
                  if (decision.instruction?.trim()) {
                    directiveMessage = new HumanMessage(
                      `[Supervisor -> ${matchedWorker.data.label}]: ${decision.instruction.trim()}`
                    );
                  }
                }
              }
            }

            return {
              update: {
                ...(directiveMessage ? { messages: [directiveMessage] } : {}),
                routeDecisions: { [node.id]: nextTarget },
                supervisorSteps: { [node.id]: currentStep + 1 },
              },
              outputPreview: nextTarget,
            };
          },
        })
      );
    } else if (node.type === "merge") {
      const mergeData = node.data;
      const incomingSources = canvas.edges
        .filter((e) => e.target === node.id)
        .map((e) => e.source);

      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: incomingSources.map((s) => state.outputs[s] ?? ""),
          fn: async (nodeSignal) => {
            const parts = incomingSources
              .map((srcId) => {
                const srcNode = nodeMap.get(srcId);
                const val = state.outputs[srcId];
                if (!val) return "";
                const title = srcNode?.data.label ?? srcId;
                return `### ${title}\n${val}`;
              })
              .filter(Boolean);

            let mergedText = parts.join("\n\n");
            let tokensUsed = 0;

            if (mergeData.mode === "summarize" && parts.length > 0) {
              const resolved =
                modelFactory === createChatModel
                  ? await resolveRuntimeModel({
                      provider: mergeData.provider,
                      modelId: mergeData.modelId,
                    })
                  : { modelId: mergeData.modelId };

              const model = modelFactory({
                provider: mergeData.provider,
                modelId: resolved.modelId,
              });
              const resolvedInst = evaluateTemplate(
                mergeData.instructions,
                buildExpressionScope(state)
              );
              let summary = "";
              const inTokens = estimateTokens(mergedText);
              tokensUsed += inTokens;
              addTokensAndCheckCap(tokenTracker, inTokens);
              let emittedAny = false;
              await withProviderExecution(
                mergeData.provider,
                async () => {
                  if (emittedAny) {
                    throw new Error("Stream interrupted after partial output.");
                  }
                  const stream = await model.stream(
                    [
                      new SystemMessage(resolvedInst),
                      new HumanMessage(mergedText),
                    ],
                    { signal: nodeSignal }
                  );
                  for await (const chunk of stream) {
                    const delta = extractTextContent(chunk.content);
                    if (delta) {
                      emittedAny = true;
                      summary += delta;
                      const dt = Math.max(1, estimateTokens(delta));
                      tokensUsed += dt;
                      addTokensAndCheckCap(tokenTracker, dt);
                      context.emit?.({
                        type: "token",
                        nodeId: node.id,
                        nodeName: mergeData.label,
                        delta,
                      });
                    }
                  }
                },
                { signal: nodeSignal }
              );
              mergedText = summary || mergedText;
            } else if (mergedText) {
              context.emit?.({
                type: "token",
                nodeId: node.id,
                nodeName: mergeData.label,
                delta: mergedText,
              });
            }

            context.collectedSegments?.push({
              nodeId: node.id,
              nodeName: mergeData.label,
              content: mergedText,
            });

            return {
              update: {
                messages: [new AIMessage(mergedText)],
                lastOutput: mergedText,
                outputs: { [node.id]: mergedText },
              },
              outputPreview: mergedText,
              tokensUsed,
            };
          },
        })
      );
    } else if (node.type === "loop") {
      const loopData = node.data;
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: state.lastOutput,
          fn: async () => {
            const count = state.loopCounts[node.id] ?? 0;
            const exitCond = loopData.exitCondition.trim();
            const shouldExitEarly =
              exitCond.length > 0 &&
              count > 0 &&
              state.lastOutput.toLowerCase().includes(exitCond.toLowerCase());

            const decision =
              !shouldExitEarly && count < loopData.maxIterations
                ? "body"
                : "done";

            return {
              update: {
                routeDecisions: { [node.id]: decision },
                loopCounts: {
                  [node.id]: decision === "body" ? count + 1 : count,
                },
              },
              outputPreview: decision,
            };
          },
        })
      );
    } else if (node.type === "tool") {
      const toolData = node.data;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        const resolvedArgs: Record<string, unknown> = {};
        for (const [k, rawTmpl] of Object.entries(toolData.inputMapping)) {
          resolvedArgs[k] = evaluateTemplateValue(rawTmpl, scope);
        }

        return recordAndWrapNode({
          node,
          state,
          retryCount: toolData.retryCount,
          retryBackoffMs: toolData.retryBackoffMs,
          timeoutMs: toolData.timeoutMs,
          inputPreview: resolvedArgs,
          fn: async (nodeSignal) => {
            const built = buildToolsForAgent(
              [{ toolId: toolData.toolId, config: toolData.toolConfig }],
              {
                userId: context.userId,
                githubConfig: toolData.github,
              }
            );
            const toolInstance = built[0];
            if (!toolInstance) {
              throw new Error(`Tool "${toolData.toolId}" is unavailable.`);
            }

            const startedAt = new Date();
            const callId = `${node.id}-${toolData.toolId}-${startedAt.getTime()}`;
            const runningEvent: ToolEvent = {
              id: callId,
              nodeId: node.id,
              nodeName: toolData.label,
              toolName: toolInstance.name,
              status: "running",
              input: resolvedArgs,
              startedAt: startedAt.toISOString(),
            };
            context.emit?.({ type: "tool_start", event: runningEvent });

            try {
              const rawResult = await toolInstance.invoke(resolvedArgs, {
                signal: nodeSignal,
              });
              const outputStr = formatToolResult(rawResult);
              const isToolErr = /^(Tool error:|Calculator error:|Read webpage error:|Custom HTTP error|Web search error:|Weather error:|ARIA error:|Prosno error:)/i.test(
                outputStr.trim()
              );

              const finishedAt = new Date();
              const completedEvent: ToolEvent = {
                ...runningEvent,
                status: isToolErr ? "error" : "completed",
                output: outputStr,
                error: isToolErr ? outputStr : undefined,
                finishedAt: finishedAt.toISOString(),
                durationMs: Math.max(
                  0,
                  finishedAt.getTime() - startedAt.getTime()
                ),
              };
              context.collectedToolEvents.push(completedEvent);
              context.emit?.({ type: "tool_end", event: completedEvent });

              if (isToolErr) {
                throw new Error(outputStr);
              }

              return {
                update: {
                  messages: [new AIMessage(outputStr)],
                  lastOutput: outputStr,
                  outputs: { [node.id]: outputStr },
                },
                outputPreview: outputStr,
              };
            } catch (error) {
              const msg =
                error instanceof Error
                  ? error.message
                  : "Tool execution failed.";
              const finishedAt = new Date();
              const failedEvent: ToolEvent = {
                ...runningEvent,
                status: "error",
                output: msg,
                error: msg,
                finishedAt: finishedAt.toISOString(),
                durationMs: Math.max(
                  0,
                  finishedAt.getTime() - startedAt.getTime()
                ),
              };
              context.collectedToolEvents.push(failedEvent);
              context.emit?.({ type: "tool_end", event: failedEvent });
              throw error;
            }
          },
        });
      });
    } else if (node.type === "approval") {
      const approvalData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        const order = ++executionOrderCounter;
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: approvalData.label,
          nodeType: "approval",
        });

        const promptText = evaluateTemplate(
          approvalData.prompt,
          buildExpressionScope(state)
        );

        const resumeValue = interrupt<
          { nodeId: string; label: string; prompt: string; lastOutput: string },
          { approved?: boolean } | boolean
        >({
          nodeId: node.id,
          label: approvalData.label,
          prompt: promptText,
          lastOutput: state.lastOutput,
        });

        const approved =
          typeof resumeValue === "boolean"
            ? resumeValue
            : Boolean(resumeValue?.approved);
        const decision: "approved" | "rejected" = approved
          ? "approved"
          : "rejected";

        const entry: NodeRunInputRecord = {
          nodeId: node.id,
          nodeName: approvalData.label,
          nodeType: "approval",
          status: "completed",
          input: promptText,
          output: decision,
          durationMs: 0,
          tokens: 0,
          order,
        };
        context.collectedNodeRuns?.push(entry);
        await context.onNodeRun?.(entry);

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: approvalData.label,
        });

        return {
          approvalDecisions: { [node.id]: decision },
          ...(approved
            ? {}
            : {
                lastOutput: "Workflow stopped: approval rejected.",
                outputs: { [node.id]: "rejected" },
              }),
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "knowledge") {
      const kbData = node.data;
      const runKnowledge = context.knowledgeSearchFn ?? searchKnowledgeBase;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        const query = evaluateTemplate(kbData.queryTemplate, scope).trim();
        return recordAndWrapNode({
          node,
          state,
          retryCount: kbData.retryCount,
          retryBackoffMs: kbData.retryBackoffMs,
          inputPreview: query,
          fn: async (nodeSignal) => {
            const res = await runKnowledge({
              kbId: kbData.kbId,
              userId: context.userId,
              query,
              topK: kbData.topK,
              minScore: kbData.scoreThreshold,
              signal: nodeSignal,
            });
            const outputText =
              res.chunks.length > 0
                ? `Sources: ${res.sources.join(", ")}\n\n${res.context}`
                : "No knowledge matches found above threshold.";
            return {
              update: {
                knowledge: res,
                lastOutput: outputText,
                outputs: { [node.id]: outputText },
              },
              outputPreview: outputText,
            };
          },
        });
      });
    } else if (node.type === "slack") {
      const slackData = node.data;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        const preview = evaluateTemplate(slackData.messageTemplate, scope);
        return recordAndWrapNode({
          node,
          state,
          retryCount: slackData.retryCount,
          retryBackoffMs: slackData.retryBackoffMs,
          inputPreview: { channel: slackData.channel, text: preview },
          fn: async (nodeSignal) => {
            const outputText = await executeSlackNode({
              data: slackData,
              scope,
              userId: context.userId,
              signal: nodeSignal,
              deps: context.appExecutors,
            });
            return {
              update: {
                lastOutput: outputText,
                outputs: { [node.id]: outputText },
              },
              outputPreview: outputText,
            };
          },
        });
      });
    } else if (node.type === "email") {
      const emailData = node.data;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        const previewTo = evaluateTemplate(emailData.toTemplate, scope);
        return recordAndWrapNode({
          node,
          state,
          retryCount: emailData.retryCount,
          retryBackoffMs: emailData.retryBackoffMs,
          inputPreview: { to: previewTo, subject: emailData.subjectTemplate },
          fn: async () => {
            const outputText = await executeEmailNode({
              data: emailData,
              scope,
              userId: context.userId,
              deps: context.appExecutors,
            });
            return {
              update: {
                lastOutput: outputText,
                outputs: { [node.id]: outputText },
              },
              outputPreview: outputText,
            };
          },
        });
      });
    } else if (node.type === "sheets") {
      const sheetsData = node.data;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        return recordAndWrapNode({
          node,
          state,
          retryCount: sheetsData.retryCount,
          retryBackoffMs: sheetsData.retryBackoffMs,
          inputPreview: {
            spreadsheetId: sheetsData.spreadsheetId,
            range: sheetsData.range,
          },
          fn: async (nodeSignal) => {
            const outputText = await executeSheetsNode({
              data: sheetsData,
              scope,
              userId: context.userId,
              signal: nodeSignal,
              deps: context.appExecutors,
            });
            return {
              update: {
                lastOutput: outputText,
                outputs: { [node.id]: outputText },
              },
              outputPreview: outputText,
            };
          },
        });
      });
    } else if (node.type === "http_request") {
      const httpData = node.data;
      graph.addNode(node.id, async (state) => {
        const scope = buildExpressionScope(state);
        const previewUrl = evaluateTemplate(httpData.urlTemplate, scope);
        return recordAndWrapNode({
          node,
          state,
          retryCount: httpData.retryCount,
          retryBackoffMs: httpData.retryBackoffMs,
          timeoutMs: httpData.timeoutMs,
          inputPreview: { method: httpData.method, url: previewUrl },
          fn: async (nodeSignal) => {
            const outputText = await executeHttpRequestNode({
              data: httpData,
              scope,
              userId: context.userId,
              signal: nodeSignal,
              deps: context.appExecutors,
            });
            return {
              update: {
                lastOutput: outputText,
                outputs: { [node.id]: outputText },
              },
              outputPreview: outputText,
            };
          },
        });
      });
    } else if (node.type === "for_each") {
      const feData = node.data;
      graph.addNode(node.id, async (state) =>
        recordAndWrapNode({
          node,
          state,
          inputPreview: feData.listExpression,
          fn: async () => {
            const prevState = state.forEachStates[node.id];
            const scope = buildExpressionScope(state);

            const items = prevState
              ? prevState.items
              : resolveForEachItems(feData.listExpression, scope, feData.maxItems);
            const index = prevState ? prevState.index : 0;
            const collected = prevState
              ? [...prevState.outputs, ...(state.lastOutput ? [state.lastOutput] : [])]
              : [];

            if (index < items.length) {
              const currentItem = items[index];
              return {
                update: {
                  item: currentItem,
                  routeDecisions: { [node.id]: "item" },
                  forEachStates: {
                    [node.id]: {
                      items,
                      index: index + 1,
                      outputs: collected,
                    },
                  },
                },
                outputPreview: `item ${index + 1}/${items.length}`,
              };
            }

            const joined = collected.join("\n\n");
            return {
              update: {
                item: null,
                routeDecisions: { [node.id]: "done" },
                lastOutput: joined,
                outputs: { [node.id]: joined },
                forEachStates: {
                  [node.id]: { items, index, outputs: collected },
                },
              },
              outputPreview: `done (${collected.length} items)`,
            };
          },
        })
      );
    }
  }

  graph.addEdge(START, validation.startNodeId);

  // Wire edges per node type
  for (const node of canvas.nodes) {
    const out = canvas.edges.filter((e) => e.source === node.id);

    if (node.type === "end") {
      graph.addEdge(node.id, END);
      continue;
    }

    if (node.type === "router") {
      const branchMap: Record<string, string> = {};
      for (const route of node.data.routes) {
        const matchEdge = out.find(
          (e) => e.sourceHandle === route.id || e.sourceHandle === route.label
        );
        if (matchEdge) {
          branchMap[route.id] = matchEdge.target;
        }
      }
      const defaultEdge = out.find((e) => e.sourceHandle === "default");
      if (defaultEdge) {
        branchMap["default"] = defaultEdge.target;
      }

      graph.addConditionalEdges(
        node.id,
        (state) => state.routeDecisions[node.id] ?? "default",
        branchMap
      );
      continue;
    }

    if (node.type === "supervisor") {
      const branchMap: Record<string, string> = {};
      for (const edge of out) {
        if (edge.sourceHandle === "worker") {
          branchMap[edge.target] = edge.target;
        } else if (edge.sourceHandle === "done") {
          branchMap["__done__"] = edge.target;
        }
      }
      graph.addConditionalEdges(
        node.id,
        (state) => state.routeDecisions[node.id] ?? "__done__",
        branchMap
      );
      continue;
    }

    if (node.type === "loop") {
      const bodyEdge = out.find((e) => e.sourceHandle === "body");
      const doneEdge = out.find((e) => e.sourceHandle === "done");
      const branchMap: Record<string, string> = {};
      if (bodyEdge) branchMap["body"] = bodyEdge.target;
      if (doneEdge) branchMap["done"] = doneEdge.target;

      graph.addConditionalEdges(
        node.id,
        (state) => state.routeDecisions[node.id] ?? "done",
        branchMap
      );
      continue;
    }

    if (node.type === "for_each") {
      const itemEdge = out.find((e) => e.sourceHandle === "item");
      const doneEdge = out.find((e) => e.sourceHandle === "done");
      const branchMap: Record<string, string> = {};
      if (itemEdge) branchMap["item"] = itemEdge.target;
      if (doneEdge) branchMap["done"] = doneEdge.target;

      graph.addConditionalEdges(
        node.id,
        (state) => state.routeDecisions[node.id] ?? "done",
        branchMap
      );
      continue;
    }

    if (node.type === "approval") {
      const approvedEdge =
        out.find((e) => e.sourceHandle === "approved") ?? out[0];
      const rejectedEdge = out.find((e) => e.sourceHandle === "rejected");
      const branchMap: Record<string, string> = {
        approved: approvedEdge ? approvedEdge.target : END,
        rejected: rejectedEdge ? rejectedEdge.target : END,
      };
      graph.addConditionalEdges(
        node.id,
        (state) => state.approvalDecisions[node.id] ?? "rejected",
        branchMap
      );
      continue;
    }

    // Standard nodes (start, trigger, agent, merge, tool) with optional error branch
    const errorEdge = out.find((e) => e.sourceHandle === "error");
    const normalEdges = out.filter((e) => e.sourceHandle !== "error");

    if (errorEdge) {
      const okTargets = normalEdges.map((e) => e.target);
      if (okTargets.length <= 1) {
        const branchMap: Record<string, string> = {
          ok: okTargets[0] ?? END,
          error: errorEdge.target,
        };
        graph.addConditionalEdges(
          node.id,
          (state) => state.routeDecisions[`${node.id}:outcome`] ?? "ok",
          branchMap
        );
      } else {
        // Fan-out on success via conditional list or fallback to direct edges
        graph.addConditionalEdges(
          node.id,
          (state) => {
            const outcome = state.routeDecisions[`${node.id}:outcome`] ?? "ok";
            return outcome === "error" ? [errorEdge.target] : okTargets;
          },
          [...okTargets, errorEdge.target]
        );
      }
    } else {
      for (const edge of normalEdges) {
        graph.addEdge(edge.source, edge.target);
      }
    }

    // Supervisor workers automatically loop back to their supervisor
    const supervisorId = workerToSupervisor.get(node.id);
    if (supervisorId) {
      graph.addEdge(node.id, supervisorId);
    }
  }

  return graph.compile(
    context.checkpointer ? { checkpointer: context.checkpointer } : undefined
  );
}
