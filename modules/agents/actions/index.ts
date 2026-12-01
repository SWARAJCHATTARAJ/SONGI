"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  parseAgentRecord,
  parseConversationRecord,
  type AgentDto,
  type ConversationDto,
} from "@/modules/agents/lib/serializers";
import { getTemplate } from "@/modules/agents/lib/templates";
import { canvasStateToDefinition } from "@/modules/builder/lib/serialize";
import { syncAgentScheduleFromCanvas } from "@/modules/runtime/lib/triggers";
import { definitionToDefaultCanvas } from "@/modules/workflows/lib/migrate-v1";
import {
  agentDefinitionSchema,
  canvasStateSchema,
  createAgentInputSchema,
  saveAgentCanvasSchema,
  starterPromptsSchema,
  updateAgentMetadataSchema,
} from "@/modules/workflows/lib/schema";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: "UNAUTHORIZED" | "NOT_FOUND" | "VALIDATION" | "INTERNAL" };

async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user?.id ?? null;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function listAgentsAction(): Promise<ActionResult<AgentDto[]>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const rows = await prisma.agent.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return { ok: true, data: rows.map(parseAgentRecord) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to load agents",
      code: "INTERNAL",
    };
  }
}

export async function getAgentAction(
  agentId: string
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const row = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    });

    if (!row) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
    }

    return { ok: true, data: parseAgentRecord(row) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to load agent",
      code: "INTERNAL",
    };
  }
}

export async function createAgentAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = createAgentInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid agent input",
        code: "VALIDATION",
      };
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
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to create agent",
      code: "INTERNAL",
    };
  }
}

export async function updateAgentMetadataAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = updateAgentMetadataSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid agent update",
        code: "VALIDATION",
      };
    }

    const input = parsed.data;
    const existing = await prisma.agent.findFirst({
      where: { id: input.agentId, userId },
    });

    if (!existing) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to update agent",
      code: "INTERNAL",
    };
  }
}

export async function saveAgentCanvasAction(
  rawInput: unknown
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = saveAgentCanvasSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid canvas payload",
        code: "VALIDATION",
      };
    }

    const input = parsed.data;
    const existing = await prisma.agent.findFirst({
      where: { id: input.agentId, userId },
    });

    if (!existing) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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

    await syncAgentScheduleFromCanvas({
      agentId: existing.id,
      userId,
      canvas: validatedCanvas,
    });

    revalidatePath("/agents");
    revalidatePath(`/agents/${existing.id}/builder`);
    return { ok: true, data: parseAgentRecord(updated) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save canvas",
      code: "INTERNAL",
    };
  }
}

export async function deleteAgentAction(
  agentId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const deleted = await prisma.agent.deleteMany({
      where: { id: agentId, userId },
    });

    if (deleted.count === 0) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
    }

    revalidatePath("/agents");
    return { ok: true, data: { id: agentId } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to delete agent",
      code: "INTERNAL",
    };
  }
}

export async function getAgentConversationsAction(
  agentId: string
): Promise<ActionResult<ConversationDto[]>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });

    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load conversations",
      code: "INTERNAL",
    };
  }
}

export async function createConversationAction(
  agentId: string
): Promise<ActionResult<ConversationDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });

    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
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
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create conversation",
      code: "INTERNAL",
    };
  }
}

export async function deleteConversationAction(
  agentId: string,
  conversationId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const deleted = await prisma.conversation.deleteMany({
      where: { id: conversationId, agentId, userId },
    });

    if (deleted.count === 0) {
      return { ok: false, error: "Conversation not found", code: "NOT_FOUND" };
    }

    return { ok: true, data: { id: conversationId } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to delete conversation",
      code: "INTERNAL",
    };
  }
}
