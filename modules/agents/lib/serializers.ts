import type { Agent, Conversation, Message } from "@/lib/generated/prisma/client";
import {
  ensureCanvasState,
  sanitizeLegacyDefinition,
} from "@/modules/workflows/lib/migrate-v1";
import {
  agentDefinitionSchema,
  messageMetadataSchema,
  starterPromptsSchema,
  toolEventsSchema,
  type AgentDefinition,
  type CanvasState,
  type MessageMetadata,
  type StarterPrompts,
  type ToolEvent,
} from "@/modules/workflows/lib/schema";

export type AgentDto = {
  id: string;
  userId: string;
  templateId: string | null;
  name: string;
  description: string;
  icon: string;
  welcomeMessage: string;
  starterPrompts: StarterPrompts;
  draftDefinition: AgentDefinition;
  canvas: CanvasState;
  publishedCanvas: CanvasState | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MessageDto = {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  toolEvents: ToolEvent[];
  metadata: MessageMetadata;
  createdAt: string;
};

export type ConversationDto = {
  id: string;
  agentId: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: MessageDto[];
};

export function parseAgentRecord(row: Agent): AgentDto {
  const starterPrompts = starterPromptsSchema.parse(
    Array.isArray(row.starterPrompts) ? row.starterPrompts : []
  );
  const parsedDef = agentDefinitionSchema.safeParse(
    sanitizeLegacyDefinition(row.draftDefinition)
  );
  const draftDefinition = parsedDef.success
    ? parsedDef.data
    : agentDefinitionSchema.parse({});
  const canvas = ensureCanvasState(row.canvas, draftDefinition);
  const publishedCanvas = row.publishedCanvas
    ? ensureCanvasState(row.publishedCanvas, draftDefinition)
    : null;

  return {
    id: row.id,
    userId: row.userId,
    templateId: row.templateId,
    name: row.name,
    description: row.description,
    icon: row.icon,
    welcomeMessage: row.welcomeMessage,
    starterPrompts,
    draftDefinition,
    canvas,
    publishedCanvas,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function parseMessageRecord(row: Message): MessageDto {
  const parsedEvents = toolEventsSchema.safeParse(
    Array.isArray(row.toolEvents) ? row.toolEvents : []
  );
  const parsedMeta = messageMetadataSchema.safeParse(
    row.metadata && typeof row.metadata === "object" ? row.metadata : {}
  );

  const role =
    row.role === "assistant" || row.role === "system" ? row.role : "user";

  return {
    id: row.id,
    conversationId: row.conversationId,
    role,
    content: row.content,
    toolEvents: parsedEvents.success ? parsedEvents.data : [],
    metadata: parsedMeta.success ? parsedMeta.data : {},
    createdAt: row.createdAt.toISOString(),
  };
}

export function parseConversationRecord(
  row: Conversation & { messages: Message[] }
): ConversationDto {
  return {
    id: row.id,
    agentId: row.agentId,
    userId: row.userId,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messages: row.messages.map(parseMessageRecord),
  };
}
