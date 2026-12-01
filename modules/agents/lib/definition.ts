import {
  agentDefinitionSchema,
  type AgentDefinition,
  type AgentToolRef,
  type GithubConfig,
  type LlmProvider,
} from "@/modules/workflows/lib/schema";

export type { AgentDefinition, AgentToolRef, GithubConfig, LlmProvider };

export function defaultDefinition(): AgentDefinition {
  return agentDefinitionSchema.parse({
    schemaVersion: 1,
    instructions: "You are a helpful assistant.",
    model: { provider: "groq", modelId: "llama-3.3-70b-versatile" },
    tools: [],
    memory: { enabled: false },
    limits: { maxToolCalls: 5, timeoutMs: 60000 },
  });
}

export function parseAgentDefinition(raw: unknown): AgentDefinition {
  const result = agentDefinitionSchema.safeParse(raw);
  if (result.success) {
    return result.data;
  }
  return defaultDefinition();
}
