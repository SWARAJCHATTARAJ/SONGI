"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { toJsonValue } from "@/lib/json";
import { withUser } from "@/lib/session";
import {
  parseAgentRecord,
  parseConversationRecord,
  type AgentDto,
  type ConversationDto,
} from "@/modules/agents/lib/serializers";
import { getTemplate } from "@/modules/agents/lib/templates";
import { canvasStateToDefinition } from "@/modules/builder/lib/serialize";
import { definitionToDefaultCanvas } from "@/modules/workflows/lib/migrate-v1";
import {
  agentDefinitionSchema,
  canvasStateSchema,
  createAgentInputSchema,
  saveAgentCanvasSchema,
  starterPromptsSchema,
  updateAgentMetadataSchema,
} from "@/modules/workflows/lib/schema";

export async function listAgentsAction(): Promise<ActionResult<AgentDto[]>> {
  return withUser("Failed to load agents", async (userId) => {
    const rows = await prisma.agent.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return { ok: true, data: rows.map(parseAgentRecord) };
  });
}

export async function getAgentAction(
  agentId: string
): Promise<ActionResult<AgentDto>> {
  return withUser("Failed to load agent", async (userId) => {
    const row = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    });

    if (!row) {
      return fail("NOT_FOUND", "Agent not found");
    }

    return { ok: true, data: parseAgentRecord(row) };
  });
}

export async function createAgentAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  return withUser("Failed to create agent", async (userId) => {
    const parsed = createAgentInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid agent input");
    }

    const input = parsed.data;
    const template = input.templateId
      ? getTemplate(input.templateId)
      : undefined;

    const validatedDefinition = agentDefinitionSchema.parse(
      template?.definition ?? {}
    );
    const validatedCanvas = canvasStateSchema.parse(
      template?.canvas ?? definitionToDefaultCanvas(validatedDefinition)
    );
    const validatedPrompts = starterPromptsSchema.parse(
      input.starterPrompts ?? template?.starterPrompts ?? []
    );

    const created = await prisma.agent.create({
      data: {
        userId,
        templateId: template?.id ?? null,
        name: input.name,
        description: input.description || template?.description || "",
        icon: input.icon || template?.icon || "🤖",
        welcomeMessage:
          input.welcomeMessage || template?.welcomeMessage || "",
        starterPrompts: toJsonValue(validatedPrompts),
        draftDefinition: toJsonValue(validatedDefinition),
        canvas: toJsonValue(validatedCanvas),
      },
    });

    revalidatePath("/agents");
    return { ok: true, data: parseAgentRecord(created) };
  });
}

export async function updateAgentMetadataAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  return withUser("Failed to update agent", async (userId) => {
    const parsed = updateAgentMetadataSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid agent update");
    }

    const input = parsed.data;
    const existing = await prisma.agent.findFirst({
      where: { id: input.agentId, userId },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const updated = await prisma.agent.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.welcomeMessage !== undefined
          ? { welcomeMessage: input.welcomeMessage }
          : {}),
        ...(input.starterPrompts !== undefined
          ? {
              starterPrompts: toJsonValue(
                starterPromptsSchema.parse(input.starterPrompts)
              ),
            }
          : {}),
      },
    });

    revalidatePath("/agents");
    revalidatePath(`/agents/${existing.id}/builder`);
    return { ok: true, data: parseAgentRecord(updated) };
  });
}

export async function saveAgentCanvasAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  return withUser("Failed to save canvas", async (userId) => {
    const parsed = saveAgentCanvasSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid canvas payload");
    }

    const input = parsed.data;
    const existing = await prisma.agent.findFirst({
      where: { id: input.agentId, userId },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const validatedCanvas = canvasStateSchema.parse(input.canvas);
    const derivedDefinition = agentDefinitionSchema.parse(
      canvasStateToDefinition(validatedCanvas)
    );

    const updated = await prisma.agent.update({
      where: { id: existing.id },
      data: {
        canvas: toJsonValue(validatedCanvas),
        draftDefinition: toJsonValue(derivedDefinition),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.welcomeMessage !== undefined
          ? { welcomeMessage: input.welcomeMessage }
          : {}),
        ...(input.starterPrompts !== undefined
          ? {
              starterPrompts: toJsonValue(
                starterPromptsSchema.parse(input.starterPrompts)
              ),
            }
          : {}),
      },
    });

    revalidatePath("/agents");
    revalidatePath(`/agents/${existing.id}/builder`);
    return { ok: true, data: parseAgentRecord(updated) };
  });
}

export async function deleteAgentAction(
  agentId: string
): Promise<ActionResult<{ id: string }>> {
  return withUser("Failed to delete agent", async (userId) => {
    const deleted = await prisma.agent.deleteMany({
      where: { id: agentId, userId },
    });

    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Agent not found");
    }

    revalidatePath("/agents");
    return { ok: true, data: { id: agentId } };
  });
}

export async function getAgentConversationsAction(
  agentId: string
): Promise<ActionResult<ConversationDto[]>> {
  return withUser("Failed to load conversations", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });

    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const conversations = await prisma.conversation.findMany({
      where: { agentId, userId },
      orderBy: { updatedAt: "desc" },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return {
      ok: true,
      data: conversations.map(parseConversationRecord),
    };
  });
}

export async function createConversationAction(
  agentId: string
): Promise<ActionResult<ConversationDto>> {
  return withUser("Failed to create conversation", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });

    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const created = await prisma.conversation.create({
      data: {
        agentId,
        userId,
        title: "New conversation",
      },
      include: { messages: true },
    });

    return { ok: true, data: parseConversationRecord(created) };
  });
}

export async function deleteConversationAction(
  agentId: string,
  conversationId: string
): Promise<ActionResult<{ id: string }>> {
  return withUser("Failed to delete conversation", async (userId) => {
    const deleted = await prisma.conversation.deleteMany({
      where: { id: conversationId, agentId, userId },
    });

    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Conversation not found");
    }

    return { ok: true, data: { id: conversationId } };
  });
}
