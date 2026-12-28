import { z } from "zod";
import {
  canvasStateSchema,
  type CanvasState,
} from "@/modules/workflows/lib/schema";

// Only tools that work with no per-user configuration.
export const GENERATABLE_TOOLS = [
  "web_search",
  "read_webpage",
  "weather",
  "calculator",
] as const;

const agentSpecSchema = z.object({
  label: z.string().trim().min(1).max(40),
  instructions: z.string().trim().min(1).max(1500),
  tools: z
    .array(z.string())
    .default([])
    .transform((tools) => [
      ...new Set(
        tools.filter((t) => (GENERATABLE_TOOLS as readonly string[]).includes(t))
      ),
    ]),
  keywords: z.string().trim().max(300).default(""),
});

// The model describes the team; the graph itself is built in code, so a sloppy
// answer can never produce broken wiring.
export const workflowSpecSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).default(""),
  welcomeMessage: z.string().trim().max(300).default(""),
  starterPrompts: z.array(z.string().trim().min(1).max(200)).max(4).default([]),
  mode: z.enum(["sequence", "router"]).default("sequence"),
  requiresApproval: z.boolean().default(false),
  agents: z.array(agentSpecSchema).min(1).max(5),
});
export type WorkflowSpec = z.infer<typeof workflowSpecSchema>;

export const WORKFLOW_SYSTEM_PROMPT = `You design small multi-agent workflows.
Reply with one JSON object and nothing else:
{"name": string, "description": string, "welcomeMessage": string,
 "starterPrompts": string[] (2-3), "mode": "sequence" | "router",
 "requiresApproval": boolean,
 "agents": [{"label": string, "instructions": string, "tools": string[], "keywords": string}]}
Rules:
- 1 to 4 agents. Use as few as the task needs.
- "sequence": each agent works on the previous agent's output.
- "router": each request goes to exactly one agent. Give every agent comma-separated "keywords" except the last, which is the fallback.
- "tools" may only contain: ${GENERATABLE_TOOLS.join(", ")}.
- "requiresApproval" is true only when a person should sign off before the final step.
- "instructions" are specific, second person, 2-4 sentences.`;

/** Reads the JSON object out of a model reply that may wrap it in prose or fences. */
export function parseWorkflowSpec(reply: string): WorkflowSpec {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in reply.");
  return workflowSpecSchema.parse(JSON.parse(reply.slice(start, end + 1)));
}

const COLUMN = 340;
const ROW = 270;

export function buildCanvasFromSpec(spec: WorkflowSpec): CanvasState {
  const nodes: unknown[] = [];
  const edges: unknown[] = [];
  const link = (source: string, target: string, handle?: string, label?: string) =>
    edges.push({
      id: `e-${source}-${handle ?? "out"}-${target}`,
      source,
      target,
      sourceHandle: handle ?? null,
      label,
    });
  const add = (id: string, type: string, x: number, y: number, data: object) =>
    nodes.push({ id, type, position: { x, y }, data });

  const agentData = (agent: WorkflowSpec["agents"][number]) => ({
    label: agent.label,
    instructions: agent.instructions,
    tools: agent.tools.map((toolId) => ({ toolId, config: {} })),
  });

  const isRouter = spec.mode === "router" && spec.agents.length > 1;
  const middleY = isRouter ? ((spec.agents.length - 1) * ROW) / 2 : 0;
  add("start-1", "start", 0, middleY, { label: "Start" });

  let previous = "start-1";
  let x = COLUMN - 80;

  // An approval gate sits before the last step of a chain, or before routing.
  const approval = () => {
    add("approval-1", "approval", x, middleY, {
      label: "Approval",
      prompt: "Approve continuing this workflow?",
    });
    link(previous, "approval-1");
    previous = "approval-1";
    x += COLUMN;
  };

  if (isRouter) {
    if (spec.requiresApproval) approval();
    const branches = spec.agents.slice(0, -1);
    add("router-1", "router", x, middleY, {
      label: "Router",
      mode: "rule",
      routes: branches.map((agent, i) => ({
        id: `route-${i + 1}`,
        label: agent.label,
        condition: agent.keywords || agent.label.toLowerCase(),
      })),
    });
    link(previous, "router-1", previous === "approval-1" ? "approved" : undefined);
    x += COLUMN;
    const endX = x + COLUMN;
    spec.agents.forEach((agent, i) => {
      const id = `agent-${i + 1}`;
      add(id, "agent", x, i * ROW, agentData(agent));
      const branch = branches[i];
      link(
        "router-1",
        id,
        branch ? `route-${i + 1}` : "default",
        branch ? agent.label : "default"
      );
      link(id, "end-1");
    });
    add("end-1", "end", endX, middleY, { label: "End" });
    if (spec.requiresApproval) {
      add("end-rejected", "end", COLUMN - 80, middleY + ROW, { label: "Stopped" });
      link("approval-1", "end-rejected", "rejected", "rejected");
    }
  } else {
    spec.agents.forEach((agent, i) => {
      if (spec.requiresApproval && i === spec.agents.length - 1 && i > 0) {
        approval();
      }
      const id = `agent-${i + 1}`;
      add(id, "agent", x, 0, agentData(agent));
      link(
        previous,
        id,
        previous === "approval-1" ? "approved" : undefined,
        previous === "approval-1" ? "approved" : undefined
      );
      previous = id;
      x += COLUMN;
    });
    add("end-1", "end", x, 0, { label: "End" });
    link(previous, "end-1");
    if (edges.some((e) => (e as { source: string }).source === "approval-1")) {
      add("end-rejected", "end", x, ROW, { label: "Stopped" });
      link("approval-1", "end-rejected", "rejected", "rejected");
    }
  }

  return canvasStateSchema.parse({ nodes, edges });
}
