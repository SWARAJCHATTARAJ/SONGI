"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { toJsonValue } from "@/lib/json";
import { withUser } from "@/lib/session";
import type { Prisma } from "@/lib/generated/prisma/client";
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
  return withUser("Failed to publish.", async (userId) => {
    const parsed = publishInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid publish input.");
    }

    const existing = await prisma.agent.findFirst({
      where: { id: parsed.data.agentId, userId },
    });
    if (!existing) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const parsedAgent = parseAgentRecord(existing);
    const validation = validateCanvasGraph(parsedAgent.canvas);
    if (!validation.valid) {
      return fail("VALIDATION", `Fix workflow errors before publishing: ${validation.errors.join(" ")}`);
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
  });
}

export async function listAgentVersionsAction(
  agentId: string
): Promise<ActionResult<AgentVersionDto[]>> {
  return withUser("Could not load versions.", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
      select: { id: true },
    });
    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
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
  });
}

export async function restoreAgentVersionAction(rawInput: {
  agentId: string;
  versionId: string;
}): Promise<ActionResult<AgentDto>> {
  return withUser("Could not restore version.", async (userId) => {
    const agent = await prisma.agent.findFirst({
      where: { id: rawInput.agentId, userId },
    });
    if (!agent) {
      return fail("NOT_FOUND", "Agent not found");
    }

    const version = await prisma.agentVersion.findFirst({
      where: { id: rawInput.versionId, agentId: agent.id },
    });
    if (!version) {
      return fail("NOT_FOUND", "Version not found");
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
  });
}

export async function duplicateAgentAction(
  agentId: string
): Promise<ActionResult<AgentDto>> {
  return withUser("Could not duplicate agent.", async (userId) => {
    const existing = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    });
    if (!existing) {
      return fail("NOT_FOUND", "Agent not found");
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
  });
}

export async function importAgentAction(
  rawPayload: unknown
): Promise<ActionResult<AgentDto>> {
  return withUser("Could not import agent.", async (userId) => {
    const parsed = agentExportSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid export file.");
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
  });
}

export async function clearConversationMemoryAction(rawInput: {
  agentId: string;
  conversationId: string;
}): Promise<ActionResult<{ cleared: true }>> {
  return withUser("Could not clear memory.", async (userId) => {
    const conv = await prisma.conversation.findFirst({
      where: {
        id: rawInput.conversationId,
        agentId: rawInput.agentId,
        userId,
      },
      select: { id: true },
    });
    if (!conv) {
      return fail("NOT_FOUND", "Conversation not found");
    }

    await prisma.$transaction([
      prisma.message.deleteMany({ where: { conversationId: conv.id } }),
      prisma.workflowCheckpointWrite.deleteMany({ where: { threadId: conv.id } }),
      prisma.workflowCheckpoint.deleteMany({ where: { threadId: conv.id } }),
    ]);

    revalidatePath(`/agents/${rawInput.agentId}/builder`);
    return { ok: true, data: { cleared: true } };
  });
}
