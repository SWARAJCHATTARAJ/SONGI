import {
  customToolConfigSchema,
  type AgentToolRef,
  type CustomToolConfig,
} from "@/modules/workflows/lib/schema";

export type { CustomToolConfig };

export function defaultCustomToolConfig(): CustomToolConfig {
  return {
    name: "fetch_api",
    description: "Fetch data from a custom HTTP endpoint",
    url: "https://api.example.com/data",
    method: "GET",
    headers: {},
    timeoutMs: 10000,
  };
}

export function parseCustomToolConfig(
  raw: Record<string, unknown> | undefined
): CustomToolConfig {
  const parsed = customToolConfigSchema.safeParse(raw ?? {});
  if (parsed.success) {
    return parsed.data;
  }
  return defaultCustomToolConfig();
}

export function isCustomHttpTool(tool: AgentToolRef): boolean {
  return tool.toolId === "custom_http";
}
