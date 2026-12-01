import type { BaseMessage } from "@langchain/core/messages";
import {
  Annotation,
  END,
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import type { CanvasState, ToolEvent } from "@/modules/workflows/lib/schema";
import { runAgentNode, type StreamEmitter } from "./run-agent-node";
import { validateCanvasGraph } from "./validate-graph";

export const WorkflowStateAnnotation = Annotation.Root({
  messages: MessagesAnnotation.spec.messages,
  lastOutput: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
});

export type CompileWorkflowContext = {
  userId: string;
  signal?: AbortSignal;
  emit?: StreamEmitter;
  collectedToolEvents: ToolEvent[];
};

export function compileWorkflowGraph(
  canvas: CanvasState,
  context: CompileWorkflowContext
) {
  const validation = validateCanvasGraph(canvas);
  if (!validation.valid) {
    throw new Error(`Invalid agent workflow: ${validation.errors.join(" ")}`);
  }

  const graph = new StateGraph<
    typeof WorkflowStateAnnotation.spec,
    typeof WorkflowStateAnnotation.State,
    typeof WorkflowStateAnnotation.Update,
    string
  >(WorkflowStateAnnotation);

  const nodeMap = new Map(canvas.nodes.map((n) => [n.id, n]));

  for (const node of canvas.nodes) {
    if (node.type === "start") {
      graph.addNode(node.id, async () => ({}));
    } else if (node.type === "end") {
      graph.addNode(node.id, async (state) => ({
        lastOutput: state.lastOutput,
      }));
    } else if (node.type === "agent") {
      const agentData = node.data;
      graph.addNode(node.id, async (state) => {
        const result = await runAgentNode({
          nodeId: node.id,
          data: agentData,
          messages: state.messages as BaseMessage[],
          userId: context.userId,
          signal: context.signal,
          emit: context.emit,
          collectedToolEvents: context.collectedToolEvents,
        });

        return {
          messages: [result.aiMessage],
          lastOutput: result.text,
        };
      });
    }
  }

  graph.addEdge(START, validation.startNodeId);

  for (const edge of canvas.edges) {
    graph.addEdge(edge.source, edge.target);
  }

  for (const node of canvas.nodes) {
    if (node.type === "end" && nodeMap.has(node.id)) {
      graph.addEdge(node.id, END);
    }
  }

  return graph.compile();
}
