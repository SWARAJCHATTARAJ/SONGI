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

export const agentNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("Agent"),
  instructions: z.string().default("You are a helpful assistant."),
  provider: llmProviderSchema.default("groq"),
  modelId: z.string().trim().min(1).default("llama-3.3-70b-versatile"),
  tools: z.array(agentToolRefSchema).default([]),
  memoryEnabled: z.boolean().default(false),
  maxToolCalls: z.number().int().min(1).max(20).default(5),
  timeoutMs: z.number().int().min(5000).max(120000).default(60000),
  github: githubConfigSchema.optional(),
});
export type AgentNodeData = z.infer<typeof agentNodeDataSchema>;

export const endNodeDataSchema = z.object({
  label: z.string().trim().min(1).default("End"),
});

export const startCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("start"),
  position: positionSchema,
  data: startNodeDataSchema,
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

export const canvasNodeSchema = z.discriminatedUnion("type", [
  startCanvasNodeSchema,
  agentCanvasNodeSchema,
  endCanvasNodeSchema,
]);
export type CanvasNode = z.infer<typeof canvasNodeSchema>;

export const canvasEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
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

export const runAgentRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(8000),
  conversationId: z.string().trim().min(1).optional(),
});

export const createAgentInputSchema = z.object({
  templateId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, "Agent name is required").max(80),
  description: z.string().trim().max(300).default(""),
  icon: z.string().trim().min(1).max(32).default("🤖"),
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
