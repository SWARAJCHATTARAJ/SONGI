import { z } from "zod";

export const llmProviderSchema = z.enum(["groq", "openai", "nvidia"]);
export type LlmProvider = z.infer<typeof llmProviderSchema>;

export const githubConfigSchema = z.object({
  owner: z.string().trim().default(""),
  repo: z.string().trim().default(""),
  defaultPrNumber: z.string().trim().default(""),
});
export type GithubConfig = z.infer<typeof githubConfigSchema>;

export const customToolConfigSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tool name is required")
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, "Tool name must be alphanumeric, _ or -"),
  description: z.string().trim().min(1, "Description is required").max(500),
  url: z.string().trim().url("Must be a valid URL"),
  method: z.enum(["GET", "POST"]).default("GET"),
  headers: z.record(z.string(), z.string()).default({}),
  timeoutMs: z.number().int().min(1000).max(30000).default(10000),
});
export type CustomToolConfig = z.infer<typeof customToolConfigSchema>;

export const agentToolRefSchema = z.object({
  toolId: z.string().trim().min(1),
  config: z.record(z.string(), z.unknown()).default({}),
});
export type AgentToolRef = z.infer<typeof agentToolRefSchema>;

export const agentModelConfigSchema = z.object({
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
});

export const agentDefinitionSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  instructions: z.string().default("You are a helpful assistant."),
  model: agentModelConfigSchema.default({
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
  }),
  tools: z.array(agentToolRefSchema).default([]),
  memory: z
    .object({
      enabled: z.boolean().default(false),
    })
    .default({ enabled: false }),
  limits: z
    .object({
      maxToolCalls: z.number().int().min(1).max(20).default(5),
      timeoutMs: z.number().int().min(5000).max(120000).default(60000),
    })
    .default({ maxToolCalls: 5, timeoutMs: 60000 }),
  github: githubConfigSchema.optional(),
});
export type AgentDefinition = z.infer<typeof agentDefinitionSchema>;

export const starterPromptsSchema = z
  .array(z.string().trim().min(1).max(300))
  .max(12)
  .default([]);
export type StarterPrompts = z.infer<typeof starterPromptsSchema>;

const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const startNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Start"),
});

export const triggerNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Trigger"),
  triggerType: z.enum(["webhook", "schedule"]).default("webhook"),
  cronExpression: z.string().trim().min(1).default("0 9 * * *"),
  timezone: z.string().trim().min(1).default("Asia/Kolkata"),
  enabled: z.boolean().default(true),
});
export type TriggerNodeData = z.infer<typeof triggerNodeDataSchema>;

export const agentNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Agent"),
  instructions: z.string().default("You are a helpful assistant."),
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
  credentialId: z.string().trim().min(1).optional(),
  tools: z.array(agentToolRefSchema).default([]),
  memoryEnabled: z.boolean().default(false),
  memoryMode: z.enum(["none", "last_n", "summary"]).optional(),
  memoryWindowSize: z.number().int().min(2).max(50).optional(),
  maxToolCalls: z.number().int().min(1).max(20).default(5),
  timeoutMs: z.number().int().min(5000).max(120000).default(60000),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
  github: githubConfigSchema.optional(),
});
export type AgentNodeData = z.infer<typeof agentNodeDataSchema>;

export const endNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("End"),
});

export const routerRouteSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1).max(40),
  condition: z.string().trim().default(""),
});
export type RouterRoute = z.infer<typeof routerRouteSchema>;

export const routerNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Router"),
  mode: z.enum(["rule", "llm"]).default("rule"),
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
  instructions: z
    .string()
    .default("Choose the best matching branch for the user request."),
  routes: z
    .array(routerRouteSchema)
    .min(1)
    .max(8)
    .default([
      { id: "route-1", label: "branch_a", condition: "" },
      { id: "route-2", label: "branch_b", condition: "" },
    ]),
  maxIterations: z.number().int().min(1).max(10).default(3),
});
export type RouterNodeData = z.infer<typeof routerNodeDataSchema>;

export const supervisorNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Supervisor"),
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
  instructions: z
    .string()
    .default(
      "Coordinate the worker agents to complete the task, then choose FINISH."
    ),
  maxSteps: z.number().int().min(1).max(15).default(5),
});
export type SupervisorNodeData = z.infer<typeof supervisorNodeDataSchema>;

export const mergeNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Merge"),
  mode: z.enum(["concat", "summarize"]).default("concat"),
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
  instructions: z
    .string()
    .default("Combine the outputs from all branches into one clear answer."),
});
export type MergeNodeData = z.infer<typeof mergeNodeDataSchema>;

export const loopNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Loop"),
  maxIterations: z.number().int().min(1).max(10).default(3),
  exitCondition: z.string().trim().default(""),
});
export type LoopNodeData = z.infer<typeof loopNodeDataSchema>;

export const toolNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Tool"),
  toolId: z.string().trim().min(1).default("weather"),
  inputMapping: z.record(z.string(), z.string()).default({ city: "{{input}}" }),
  toolConfig: z.record(z.string(), z.unknown()).default({}),
  github: githubConfigSchema.optional(),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
  timeoutMs: z.number().int().min(1000).max(120000).optional(),
});
export type ToolNodeData = z.infer<typeof toolNodeDataSchema>;

export const approvalNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Approval"),
  prompt: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .default("Approve continuing this workflow?"),
});
export type ApprovalNodeData = z.infer<typeof approvalNodeDataSchema>;

export const knowledgeNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Knowledge"),
  kbId: z.string().trim().default(""),
  queryTemplate: z.string().default("{{ input }}"),
  topK: z.number().int().min(1).max(10).default(4),
  scoreThreshold: z.number().min(0).max(1).default(0.35),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
});
export type KnowledgeNodeData = z.infer<typeof knowledgeNodeDataSchema>;

export const slackNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Slack"),
  credentialId: z.string().trim().default(""),
  channel: z.string().trim().default("#general"),
  messageTemplate: z.string().default("{{ lastOutput }}"),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
});
export type SlackNodeData = z.infer<typeof slackNodeDataSchema>;

export const emailNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Email"),
  credentialId: z.string().trim().default(""),
  toTemplate: z.string().default(""),
  subjectTemplate: z.string().default("Message from Songi"),
  bodyTemplate: z.string().default("{{ lastOutput }}"),
  allowedRecipients: z.array(z.string().trim().min(1)).default([]),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
});
export type EmailNodeData = z.infer<typeof emailNodeDataSchema>;

export const sheetsNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Google Sheets"),
  credentialId: z.string().trim().default(""),
  spreadsheetId: z.string().trim().default(""),
  range: z.string().trim().default("Sheet1!A:Z"),
  valuesTemplate: z.string().default('["{{ input }}", "{{ lastOutput }}"]'),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
});
export type SheetsNodeData = z.infer<typeof sheetsNodeDataSchema>;

export const httpRequestNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("HTTP Request"),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
  urlTemplate: z.string().default(""),
  headers: z.record(z.string(), z.string()).default({}),
  bodyTemplate: z.string().default(""),
  credentialId: z.string().trim().optional(),
  timeoutMs: z.number().int().min(1000).max(60000).default(15000),
  retryCount: z.number().int().min(0).max(3).optional(),
  retryBackoffMs: z.number().int().min(100).max(10000).optional(),
});
export type HttpRequestNodeData = z.infer<typeof httpRequestNodeDataSchema>;

export const forEachNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("For Each"),
  listExpression: z.string().default("{{ trigger.payload.items }}"),
  maxItems: z.number().int().min(1).max(50).default(20),
});
export type ForEachNodeData = z.infer<typeof forEachNodeDataSchema>;

export const startCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("start"),
  position: positionSchema,
  data: startNodeDataSchema,
});

export const triggerCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("trigger"),
  position: positionSchema,
  data: triggerNodeDataSchema,
});

export const agentCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("agent"),
  position: positionSchema,
  data: agentNodeDataSchema,
});

export const endCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("end"),
  position: positionSchema,
  data: endNodeDataSchema,
});

export const routerCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("router"),
  position: positionSchema,
  data: routerNodeDataSchema,
});

export const supervisorCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("supervisor"),
  position: positionSchema,
  data: supervisorNodeDataSchema,
});

export const mergeCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("merge"),
  position: positionSchema,
  data: mergeNodeDataSchema,
});

export const loopCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("loop"),
  position: positionSchema,
  data: loopNodeDataSchema,
});

export const toolCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("tool"),
  position: positionSchema,
  data: toolNodeDataSchema,
});

export const approvalCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("approval"),
  position: positionSchema,
  data: approvalNodeDataSchema,
});

export const knowledgeCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("knowledge"),
  position: positionSchema,
  data: knowledgeNodeDataSchema,
});

export const slackCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("slack"),
  position: positionSchema,
  data: slackNodeDataSchema,
});

export const emailCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("email"),
  position: positionSchema,
  data: emailNodeDataSchema,
});

export const sheetsCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("sheets"),
  position: positionSchema,
  data: sheetsNodeDataSchema,
});

export const httpRequestCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("http_request"),
  position: positionSchema,
  data: httpRequestNodeDataSchema,
});

export const forEachCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("for_each"),
  position: positionSchema,
  data: forEachNodeDataSchema,
});

export const canvasNodeSchema = z.discriminatedUnion("type", [
  startCanvasNodeSchema,
  triggerCanvasNodeSchema,
  agentCanvasNodeSchema,
  endCanvasNodeSchema,
  routerCanvasNodeSchema,
  supervisorCanvasNodeSchema,
  mergeCanvasNodeSchema,
  loopCanvasNodeSchema,
  toolCanvasNodeSchema,
  approvalCanvasNodeSchema,
  knowledgeCanvasNodeSchema,
  slackCanvasNodeSchema,
  emailCanvasNodeSchema,
  sheetsCanvasNodeSchema,
  httpRequestCanvasNodeSchema,
  forEachCanvasNodeSchema,
]);
export type CanvasNode = z.infer<typeof canvasNodeSchema>;
export type CanvasNodeType = CanvasNode["type"];

export const canvasEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  label: z.string().optional(),
});
export type CanvasEdge = z.infer<typeof canvasEdgeSchema>;

export const canvasViewportSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().positive(),
});

export const canvasStateSchema = z.object({
  nodes: z.array(canvasNodeSchema),
  edges: z.array(canvasEdgeSchema),
  viewport: canvasViewportSchema.optional(),
});
export type CanvasState = z.infer<typeof canvasStateSchema>;

export const toolEventSchema = z.object({
  id: z.string().min(1),
  nodeId: z.string().optional(),
  nodeName: z.string().optional(),
  toolName: z.string().min(1),
  status: z.enum(["running", "completed", "error"]),
  input: z.unknown().optional(),
  output: z.string().optional(),
  error: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
});
export type ToolEvent = z.infer<typeof toolEventSchema>;

export const toolEventsSchema = z.array(toolEventSchema).default([]);

export const messageNodeSegmentSchema = z.object({
  nodeId: z.string(),
  nodeName: z.string(),
  content: z.string(),
});
export type MessageNodeSegment = z.infer<typeof messageNodeSegmentSchema>;

export const messageMetadataSchema = z.object({
  nodeSegments: z.array(messageNodeSegmentSchema).optional(),
  pendingApproval: z
    .object({
      threadId: z.string(),
      nodeId: z.string(),
      label: z.string(),
      prompt: z.string(),
      resolved: z.boolean().optional(),
      approved: z.boolean().optional(),
    })
    .optional(),
});
export type MessageMetadata = z.infer<typeof messageMetadataSchema>;

export const runAgentRequestSchema = z.union([
  z.object({
    message: z.string().trim().min(1, "Message is required").max(8000),
    conversationId: z.string().trim().min(1).optional(),
  }),
  z.object({
    conversationId: z.string().trim().min(1),
    resume: z.object({
      threadId: z.string().trim().min(1),
      approved: z.boolean(),
    }),
  }),
]);

export const createAgentInputSchema = z.object({
  templateId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, "Agent name is required").max(80),
  description: z.string().trim().max(300).default(""),
  icon: z.string().trim().min(1).max(32).default("face"),
  welcomeMessage: z.string().trim().max(500).default(""),
  starterPrompts: starterPromptsSchema.optional(),
});

export const updateAgentMetadataSchema = z.object({
  agentId: z.string().trim().min(1),
  name: z.string().trim().min(1, "Agent name is required").max(80),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().min(1).max(32).optional(),
  welcomeMessage: z.string().trim().max(500).optional(),
  starterPrompts: starterPromptsSchema.optional(),
});

export const saveAgentCanvasSchema = z.object({
  agentId: z.string().trim().min(1),
  canvas: canvasStateSchema,
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  welcomeMessage: z.string().trim().max(500).optional(),
  starterPrompts: starterPromptsSchema.optional(),
});
