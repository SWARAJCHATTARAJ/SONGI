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
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { z } from "zod";
import { buildToolsForAgent } from "@/modules/tools/lib/registry";
import type {
  CanvasNode,
  CanvasState,
  MessageNodeSegment,
  RouterNodeData,
  ToolEvent,
} from "@/modules/workflows/lib/schema";
import { createChatModel } from "./llm-factory";
import {
  addTokensAndCheckCap,
  estimateTokens,
  extractTextContent,
  formatToolResult,
  runAgentNode,
  type StreamEmitter,
  type TokenTracker,
} from "./run-agent-node";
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
  loopCounts: Annotation<Record<string, number>>({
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
  checkpointer?: BaseCheckpointSaver;
  modelFactory?: typeof createChatModel;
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
  provider: "groq" | "openai" | "nvidia";
  modelId: string;
  schema: T;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
}): Promise<z.infer<T> | null> {
  const model = params.modelFactory({
    provider: params.provider,
    modelId: params.modelId,
    temperature: 0,
  });

  const messages = [
    new SystemMessage(params.systemPrompt),
    new HumanMessage(params.userPrompt),
  ];

  if (model.withStructuredOutput) {
    try {
      const structured = model.withStructuredOutput(params.schema);
      const res = await structured.invoke(messages, { signal: params.signal });
      const parsed = params.schema.safeParse(res);
      if (parsed.success) return parsed.data;
    } catch {
      // Fall back to plain JSON prompt parsing
    }
  }

  try {
    const raw = await model.invoke(
      [
        new SystemMessage(
          `${params.systemPrompt}\nRespond ONLY with valid JSON matching the schema.`
        ),
        new HumanMessage(params.userPrompt),
      ],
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
  modelFactory: typeof createChatModel;
  signal?: AbortSignal;
}): Promise<string> {
  const { data, text, modelFactory, signal } = params;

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

  const decision = await runStructuredDecision({
    modelFactory,
    provider: data.provider,
    modelId: data.modelId,
    schema: decisionSchema,
    systemPrompt: `${data.instructions}\nChoose exactly one branch:\n${branchDescriptions}\n- "default": fallback if none match`,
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

function resolveTemplateValue(
  template: string,
  state: WorkflowState
): string {
  const userText = getLastUserText(state.messages as BaseMessage[]);
  return template
    .replaceAll("{{input}}", userText)
    .replaceAll("{{lastOutput}}", state.lastOutput)
    .replace(/\{\{outputs\.([^}]+)\}\}/g, (_, key: string) => {
      return state.outputs[key.trim()] ?? "";
    });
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

  for (const edge of canvas.edges) {
    const src = nodeMap.get(edge.source);
    if (src?.type === "supervisor" && edge.sourceHandle === "worker") {
      const list = supervisorWorkerMap.get(src.id) ?? [];
      list.push(edge.target);
      supervisorWorkerMap.set(src.id, list);
      workerToSupervisor.set(edge.target, src.id);
    }
  }

  const graph = new StateGraph<
    typeof WorkflowStateAnnotation.spec,
    typeof WorkflowStateAnnotation.State,
    typeof WorkflowStateAnnotation.Update,
    string
  >(WorkflowStateAnnotation);

  for (const node of canvas.nodes) {
    if (node.type === "start") {
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: node.data.label,
          nodeType: "start",
        });
        const inputText = getLastUserText(state.messages as BaseMessage[]);
        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: node.data.label,
        });
        return {
          outputs: { [node.id]: inputText },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "end") {
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: node.data.label,
          nodeType: "end",
        });
        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: node.data.label,
        });
        return {
          lastOutput: state.lastOutput,
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "agent") {
      const agentData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        const result = await runAgentNode({
          nodeId: node.id,
          data: agentData,
          messages: state.messages as BaseMessage[],
          userId: context.userId,
          signal: context.signal,
          emit: context.emit,
          collectedToolEvents: context.collectedToolEvents,
          collectedSegments: context.collectedSegments,
          modelFactory,
          tokenTracker,
        });

        return {
          messages: [result.aiMessage],
          lastOutput: result.text,
          outputs: { [node.id]: result.text },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "router") {
      const routerData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: routerData.label,
          nodeType: "router",
        });

        const currentCount = state.loopCounts[node.id] ?? 0;
        let chosen = "default";

        if (currentCount < routerData.maxIterations) {
          const textToRoute =
            state.lastOutput || getLastUserText(state.messages as BaseMessage[]);
          chosen = await resolveRouterBranch({
            data: routerData,
            text: textToRoute,
            modelFactory,
            signal: context.signal,
          });
        }

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: routerData.label,
        });

        return {
          routeDecisions: { [node.id]: chosen },
          loopCounts: { [node.id]: currentCount + 1 },
          outputs: { [node.id]: chosen },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "supervisor") {
      const supData = node.data;
      const workerIds = supervisorWorkerMap.get(node.id) ?? [];
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: supData.label,
          nodeType: "supervisor",
        });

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
          const decision = await runStructuredDecision({
            modelFactory,
            provider: supData.provider,
            modelId: supData.modelId,
            schema: decisionSchema,
            systemPrompt: `${supData.instructions}\n\nAvailable workers:\n${workerRoster}\n\nChoose the next worker to act, or "FINISH" when the task is complete.`,
            userPrompt: `User task: ${userTask}\n\nCompleted work so far:\n${outputsSummary || "(none yet)"}\n\nSteps taken: ${currentStep}/${supData.maxSteps}`,
            signal: context.signal,
          });

          if (decision && decision.next !== "FINISH") {
            const matchedWorker = workers.find(
              (w) => w.data.label.toLowerCase() === decision.next.toLowerCase()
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

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: supData.label,
        });

        return {
          ...(directiveMessage ? { messages: [directiveMessage] } : {}),
          routeDecisions: { [node.id]: nextTarget },
          supervisorSteps: { [node.id]: currentStep + 1 },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "merge") {
      const mergeData = node.data;
      const incomingSources = canvas.edges
        .filter((e) => e.target === node.id)
        .map((e) => e.source);

      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: mergeData.label,
          nodeType: "merge",
        });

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

        if (mergeData.mode === "summarize" && parts.length > 0) {
          const model = modelFactory({
            provider: mergeData.provider,
            modelId: mergeData.modelId,
          });
          const stream = await model.stream(
            [
              new SystemMessage(mergeData.instructions),
              new HumanMessage(mergedText),
            ],
            { signal: context.signal }
          );
          let summary = "";
          addTokensAndCheckCap(tokenTracker, estimateTokens(mergedText));
          for await (const chunk of stream) {
            const delta = extractTextContent(chunk.content);
            if (delta) {
              summary += delta;
              addTokensAndCheckCap(
                tokenTracker,
                Math.max(1, estimateTokens(delta))
              );
              context.emit?.({
                type: "token",
                nodeId: node.id,
                nodeName: mergeData.label,
                delta,
              });
            }
          }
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
        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: mergeData.label,
        });

        return {
          messages: [new AIMessage(mergedText)],
          lastOutput: mergedText,
          outputs: { [node.id]: mergedText },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "loop") {
      const loopData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: loopData.label,
          nodeType: "loop",
        });

        const count = state.loopCounts[node.id] ?? 0;
        const exitCond = loopData.exitCondition.trim();
        const shouldExitEarly =
          exitCond.length > 0 &&
          count > 0 &&
          state.lastOutput.toLowerCase().includes(exitCond.toLowerCase());

        const decision =
          !shouldExitEarly && count < loopData.maxIterations ? "body" : "done";

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: loopData.label,
        });

        return {
          routeDecisions: { [node.id]: decision },
          loopCounts: {
            [node.id]: decision === "body" ? count + 1 : count,
          },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "tool") {
      const toolData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: toolData.label,
          nodeType: "tool",
        });

        const built = buildToolsForAgent(
          [{ toolId: toolData.toolId, config: toolData.toolConfig }],
          {
            userId: context.userId,
            githubConfig: toolData.github,
          }
        );
        const toolInstance = built[0];
        const resolvedArgs: Record<string, unknown> = {};
        for (const [k, rawTmpl] of Object.entries(toolData.inputMapping)) {
          resolvedArgs[k] = resolveTemplateValue(rawTmpl, state);
        }

        const startedAt = new Date();
        const callId = `${node.id}-${toolData.toolId}-${startedAt.getTime()}`;
        const runningEvent: ToolEvent = {
          id: callId,
          nodeId: node.id,
          nodeName: toolData.label,
          toolName: toolInstance?.name ?? toolData.toolId,
          status: "running",
          input: resolvedArgs,
          startedAt: startedAt.toISOString(),
        };
        context.emit?.({ type: "tool_start", event: runningEvent });

        let outputStr = "";
        let status: "completed" | "error" = "completed";
        let errorMsg: string | undefined;

        if (!toolInstance) {
          status = "error";
          errorMsg = `Tool "${toolData.toolId}" is unavailable.`;
          outputStr = errorMsg;
        } else {
          try {
            const rawResult = await toolInstance.invoke(resolvedArgs, {
              signal: context.signal,
            });
            outputStr = formatToolResult(rawResult);
            if (/error:/i.test(outputStr.slice(0, 60))) {
              status = "error";
              errorMsg = outputStr;
            }
          } catch (error) {
            status = "error";
            errorMsg =
              error instanceof Error ? error.message : "Tool execution failed.";
            outputStr = `Tool error: ${errorMsg}`;
          }
        }

        const finishedAt = new Date();
        const completedEvent: ToolEvent = {
          ...runningEvent,
          status,
          output: outputStr,
          error: errorMsg,
          finishedAt: finishedAt.toISOString(),
          durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
        };
        context.collectedToolEvents.push(completedEvent);
        context.emit?.({ type: "tool_end", event: completedEvent });

        context.emit?.({
          type: "node_end",
          nodeId: node.id,
          label: toolData.label,
        });

        return {
          messages: [new AIMessage(outputStr)],
          lastOutput: outputStr,
          outputs: { [node.id]: outputStr },
          nodeExecutions: 1,
        };
      });
    } else if (node.type === "approval") {
      const approvalData = node.data;
      graph.addNode(node.id, async (state) => {
        assertExecutionBudget(state, maxExec);
        context.emit?.({
          type: "node_start",
          nodeId: node.id,
          label: approvalData.label,
          nodeType: "approval",
        });

        const resumeValue = interrupt<
          { nodeId: string; label: string; prompt: string; lastOutput: string },
          { approved?: boolean } | boolean
        >({
          nodeId: node.id,
          label: approvalData.label,
          prompt: approvalData.prompt,
          lastOutput: state.lastOutput,
        });

        const approved =
          typeof resumeValue === "boolean"
            ? resumeValue
            : Boolean(resumeValue?.approved);
        const decision: "approved" | "rejected" = approved
          ? "approved"
          : "rejected";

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

    // Standard nodes (start, agent, merge, tool)
    for (const edge of out) {
      graph.addEdge(edge.source, edge.target);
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
