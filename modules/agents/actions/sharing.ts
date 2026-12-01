"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { ActionResult } from "@/modules/agents/actions";
import {
  agentExportSchema,
  stripCredentialsFromCanvas,
} from "@/modules/agents/lib/export-import";
import {
  parseAgentRecord,
  type AgentDto,
} from "@/modules/agents/lib/serializers";
import { canvasStateToDefinition } from "@/modules/builder/lib/serialize";
import { syncAgentScheduleFromCanvas } from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import {
  agentDefinitionSchema,
  canvasStateSchema,
} from "@/modules/workflows/lib/schema";

async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user?.id ?? null;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export type AgentVersionDto = {
  id: string;
  agentId: string;
  version: number;
  note: string;
  createdAt: string;
};

const publishInputSchema = z.object({
  agentId: z.string().trim().min(1),
  note: z.string().trim().max(300).default(""),
});

export async function publishAgentAction(
  rawInput: unknown
): Promise<ActionResult<{ agent: AgentDto; version: AgentVersionDto }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = publishInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid publish input.",
        code: "VALIDATION",
      };
    }

    const existing = await prisma.agent.findFirst({
      where: { id: parsed.data.agentId, userId },
    });
    if (!existing) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
    }

    const parsedAgent = parseAgentRecord(existing);
    const validation = validateCanvasGraph(parsedAgent.canvas);
    if (!validation.valid) {
      return {
        ok: false,
        error: `Fix workflow errors before publishing: ${validation.errors.join(" ")}`,
        code: "VALIDATION",
      };
    }

    const latestVersion = await prisma.agentVersion.findFirst({
      where: { agentId: existing.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latestVersion?.version ?? 0) + 1;
    const now = new Date();

    const [updatedAgent, createdVersion] = await prisma.$transaction([
      prisma.agent.update({
        where: { id: existing.id },
        data: {
          publishedCanvas: toJsonValue(parsedAgent.canvas),
          publishedAt: now,
        },
      }),
      prisma.agentVersion.create({
        data: {
          agentId: existing.id,
          version: nextVersion,
          note: parsed.data.note,
          canvas: toJsonValue(parsedAgent.canvas),
        },
      }),
    ]);

    await syncAgentScheduleFromCanvas({
      agentId: existing.id,
      userId,
      canvas: parsedAgent.canvas,
    });

    revalidatePath(`/agents/${existing.id}/builder`);
    return {
      ok: true,
      data: {
        agent: parseAgentRecord(updatedAgent),
        version: {
          id: createdVersion.id,
          agentId: createdVersion.agentId,
          version: createdVersion.version,
          note: createdVersion.note,
          createdAt: createdVersion.createdAt.toISOString(),
        },
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to publish.",
      code: "INTERNAL",
    };
  }
}

export async function listAgentVersionsAction(
  agentId: string
): Promise<ActionResult<AgentVersionDto[]>> {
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

    const versions = await prisma.agentVersion.findMany({
      where: { agentId },
      orderBy: { version: "desc" },
      take: 30,
      select: {
        id: true,
        agentId: true,
        version: true,
        note: true,
        createdAt: true,
      },
    });

    return {
      ok: true,
      data: versions.map((v) => ({
        id: v.id,
        agentId: v.agentId,
        version: v.version,
        note: v.note,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not load versions.",
      code: "INTERNAL",
    };
  }
}

export async function restoreAgentVersionAction(rawInput: {
  agentId: string;
  versionId: string;
}): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const agent = await prisma.agent.findFirst({
      where: { id: rawInput.agentId, userId },
    });
    if (!agent) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
    }

    const version = await prisma.agentVersion.findFirst({
      where: { id: rawInput.versionId, agentId: agent.id },
    });
    if (!version) {
      return { ok: false, error: "Version not found", code: "NOT_FOUND" };
    }

    const restoredCanvas = canvasStateSchema.parse(version.canvas);
    const derivedDefinition = agentDefinitionSchema.parse(
      canvasStateToDefinition(restoredCanvas)
    );

    const updated = await prisma.agent.update({
      where: { id: agent.id },
      data: {
        canvas: toJsonValue(restoredCanvas),
        draftDefinition: toJsonValue(derivedDefinition),
      },
    });

    revalidatePath(`/agents/${agent.id}/builder`);
    return { ok: true, data: parseAgentRecord(updated) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not restore version.",
      code: "INTERNAL",
    };
  }
}

export async function duplicateAgentAction(
  agentId: string
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const existing = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    });
    if (!existing) {
      return { ok: false, error: "Agent not found", code: "NOT_FOUND" };
    }

    const copy = await prisma.agent.create({
      data: {
        userId,
        templateId: existing.templateId,
        name: `${existing.name.slice(0, 68)} (Copy)`,
        description: existing.description,
        icon: existing.icon,
        welcomeMessage: existing.welcomeMessage,
        starterPrompts: existing.starterPrompts as Prisma.InputJsonValue,
        draftDefinition: existing.draftDefinition as Prisma.InputJsonValue,
        canvas: existing.canvas as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/agents");
    return { ok: true, data: parseAgentRecord(copy) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not duplicate agent.",
      code: "INTERNAL",
    };
  }
}

export async function importAgentAction(
  rawPayload: unknown
): Promise<ActionResult<AgentDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = agentExportSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid export file.",
        code: "VALIDATION",
      };
    }

    const { canvas } = stripCredentialsFromCanvas(parsed.data.canvas);
    const derivedDefinition = agentDefinitionSchema.parse(
      canvasStateToDefinition(canvas)
    );

    // Avoid exact name collision for this user
    const existingNames = await prisma.agent.findMany({
      where: { userId },
      select: { name: true },
    });
    const usedNames = new Set(existingNames.map((a) => a.name.toLowerCase()));
    let finalName = parsed.data.name;
    if (usedNames.has(finalName.toLowerCase())) {
      let suffix = 2;
      let candidate = `${parsed.data.name.slice(0, 65)} (Imported)`;
      while (usedNames.has(candidate.toLowerCase())) {
        candidate = `${parsed.data.name.slice(0, 60)} (Imported ${suffix})`;
        suffix += 1;
      }
      finalName = candidate;
    }

    const created = await prisma.agent.create({
      data: {
        userId,
        name: finalName,
        description: parsed.data.description,
        icon: "bot",
        welcomeMessage: parsed.data.welcomeMessage,
        starterPrompts: toJsonValue(parsed.data.starterPrompts),
        draftDefinition: toJsonValue(derivedDefinition),
        canvas: toJsonValue(canvas),
      },
    });

    revalidatePath("/agents");
    return { ok: true, data: parseAgentRecord(created) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not import agent.",
      code: "INTERNAL",
    };
  }
}

export async function clearConversationMemoryAction(rawInput: {
  agentId: string;
  conversationId: string;
}): Promise<ActionResult<{ cleared: true }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const conv = await prisma.conversation.findFirst({
      where: {
        id: rawInput.conversationId,
        agentId: rawInput.agentId,
        userId,
      },
      select: { id: true },
    });
    if (!conv) {
      return { ok: false, error: "Conversation not found", code: "NOT_FOUND" };
    }

    await prisma.$transaction([
      prisma.message.deleteMany({ where: { conversationId: conv.id } }),
      prisma.workflowCheckpointWrite.deleteMany({ where: { threadId: conv.id } }),
      prisma.workflowCheckpoint.deleteMany({ where: { threadId: conv.id } }),
    ]);

    revalidatePath(`/agents/${rawInput.agentId}/builder`);
    return { ok: true, data: { cleared: true } };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not clear memory.",
      code: "INTERNAL",
    };
  }
}
