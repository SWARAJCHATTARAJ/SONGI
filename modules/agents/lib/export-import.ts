import { z } from "zod";
import {
  canvasStateSchema,
  starterPromptsSchema,
  type CanvasNode,
  type CanvasState,
  type StarterPrompts,
} from "@/modules/workflows/lib/schema";

export const AGENT_EXPORT_VERSION = 1 as const;

export const agentExportSchema = z.object({
  version: z.literal(AGENT_EXPORT_VERSION),
  name: z.string().trim().min(1, "Agent name is required").max(80),
  description: z.string().trim().max(500).default(""),
  welcomeMessage: z.string().trim().max(500).default(""),
  starterPrompts: starterPromptsSchema.default([]),
  canvas: canvasStateSchema,
});

export type AgentExportPayload = z.infer<typeof agentExportSchema>;

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "x-api-key",
  "api-key",
  "apikey",
  "x-auth-token",
  "cookie",
]);

function stripNodeCredentials(node: CanvasNode): {
  node: CanvasNode;
  strippedCount: number;
} {
  let stripped = 0;

  if (node.type === "agent") {
    const nextData = { ...node.data };
    if (nextData.credentialId) {
      delete nextData.credentialId;
      stripped += 1;
    }
    nextData.tools = nextData.tools.map((t) => {
      if (t.toolId === "custom_http" && t.config && typeof t.config.headers === "object") {
        const cleanHeaders: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(t.config.headers as Record<string, unknown>)) {
          if (SENSITIVE_HEADER_KEYS.has(k.toLowerCase())) {
            stripped += 1;
          } else {
            cleanHeaders[k] = v;
          }
        }
        return { ...t, config: { ...t.config, headers: cleanHeaders } };
      }
      return t;
    });
    return { node: { ...node, data: nextData }, strippedCount: stripped };
  }

  if (node.type === "slack" || node.type === "email" || node.type === "sheets") {
    const nextData = { ...node.data };
    if (nextData.credentialId) {
      nextData.credentialId = "";
      stripped += 1;
    }
    return {
      node: { ...node, data: nextData } as CanvasNode,
      strippedCount: stripped,
    };
  }

  if (node.type === "http_request") {
    const nextData = { ...node.data };
    if (nextData.credentialId) {
      delete nextData.credentialId;
      stripped += 1;
    }
    const cleanHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(nextData.headers)) {
      if (SENSITIVE_HEADER_KEYS.has(k.toLowerCase())) {
        stripped += 1;
      } else {
        cleanHeaders[k] = v;
      }
    }
    nextData.headers = cleanHeaders;
    return { node: { ...node, data: nextData }, strippedCount: stripped };
  }

  return { node, strippedCount: 0 };
}

export function stripCredentialsFromCanvas(canvas: CanvasState): {
  canvas: CanvasState;
  strippedCount: number;
} {
  let strippedCount = 0;
  const cleanedNodes = canvas.nodes.map((node) => {
    const res = stripNodeCredentials(node);
    strippedCount += res.strippedCount;
    return res.node;
  });

  return {
    canvas: canvasStateSchema.parse({
      ...canvas,
      nodes: cleanedNodes,
    }),
    strippedCount,
  };
}

export function buildAgentExportPayload(agent: {
  name: string;
  description: string;
  welcomeMessage: string;
  starterPrompts: StarterPrompts;
  canvas: CanvasState;
}): AgentExportPayload {
  const { canvas } = stripCredentialsFromCanvas(agent.canvas);
  return {
    version: AGENT_EXPORT_VERSION,
    name: agent.name,
    description: agent.description,
    welcomeMessage: agent.welcomeMessage,
    starterPrompts: agent.starterPrompts,
    canvas,
  };
}

export function downloadAgentExport(
  agent: Parameters<typeof buildAgentExportPayload>[0]
) {
  const json = JSON.stringify(buildAgentExportPayload(agent), null, 2);
  const url = URL.createObjectURL(
    new Blob([json], { type: "application/json" })
  );
  const slug = agent.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "agent";
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug}.songi.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export type ImportPreviewResult =
  | {
      valid: true;
      payload: AgentExportPayload;
      nodeCount: number;
      strippedCredentials: number;
    }
  | {
      valid: false;
      error: string;
    };

export function previewImportedAgentJson(rawJson: string): ImportPreviewResult {
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: "File does not contain valid JSON." };
  }

  const parsed = agentExportSchema.safeParse(parsedRaw);
  if (!parsed.success) {
    return {
      valid: false,
      error: parsed.error.issues[0]?.message ?? "Invalid Songi agent export.",
    };
  }

  const sanitized = stripCredentialsFromCanvas(parsed.data.canvas);
  return {
    valid: true,
    payload: {
      ...parsed.data,
      canvas: sanitized.canvas,
    },
    nodeCount: sanitized.canvas.nodes.length,
    strippedCredentials: sanitized.strippedCount,
  };
}
