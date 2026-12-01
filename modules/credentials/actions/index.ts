"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { ActionResult } from "@/modules/agents/actions";
import {
  buildMaskedHint,
  decryptCredentialPayload,
  encryptCredentialPayload,
} from "@/modules/credentials/lib/crypto";
import {
  credentialPayloadSchema,
  type CredentialType,
  type MaskedCredentialDto,
} from "@/modules/credentials/lib/types";
import {
  assertSafeExternalUrlWithDns,
  safeFetchWithRedirects,
} from "@/modules/tools/lib/trim";

async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user?.id ?? null;
}

const createCredentialInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  payload: credentialPayloadSchema,
});

const renameCredentialInputSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1, "Name is required").max(80),
});

function toMaskedDto(row: {
  id: string;
  name: string;
  type: string;
  maskedHint: string;
  createdAt: Date;
  updatedAt: Date;
}): MaskedCredentialDto {
  return {
    id: row.id,
    name: row.name,
    type: row.type as CredentialType,
    maskedHint: row.maskedHint,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCredentialsAction(): Promise<
  ActionResult<MaskedCredentialDto[]>
> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const rows = await prisma.credential.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        type: true,
        maskedHint: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return { ok: true, data: rows.map(toMaskedDto) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not load credentials.",
      code: "INTERNAL",
    };
  }
}

export async function createCredentialAction(
  rawInput: unknown
): Promise<ActionResult<MaskedCredentialDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = createCredentialInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid credential input.",
        code: "VALIDATION",
      };
    }

    if (
      parsed.data.payload.type === "slack" &&
      parsed.data.payload.mode === "webhook"
    ) {
      const parsedUrl = await assertSafeExternalUrlWithDns(
        parsed.data.payload.secret
      );
      if (parsedUrl.protocol !== "https:") {
        return {
          ok: false,
          error: "Slack webhook URL must use HTTPS.",
          code: "VALIDATION",
        };
      }
    }

    if (parsed.data.payload.type === "smtp") {
      await assertSafeExternalUrlWithDns(
        `https://${parsed.data.payload.host}:${parsed.data.payload.port}`
      );
    }

    const encrypted = encryptCredentialPayload(parsed.data.payload);
    const maskedHint = buildMaskedHint(parsed.data.payload);

    const created = await prisma.credential.create({
      data: {
        userId,
        name: parsed.data.name,
        type: parsed.data.payload.type,
        encryptedPayload: encrypted.encryptedPayload,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        maskedHint,
      },
      select: {
        id: true,
        name: true,
        type: true,
        maskedHint: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    revalidatePath("/credentials");
    return { ok: true, data: toMaskedDto(created) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not save credential.",
      code: "INTERNAL",
    };
  }
}

export async function renameCredentialAction(
  rawInput: unknown
): Promise<ActionResult<MaskedCredentialDto>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const parsed = renameCredentialInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid input.",
        code: "VALIDATION",
      };
    }

    const existing = await prisma.credential.findFirst({
      where: { id: parsed.data.id, userId },
      select: { id: true },
    });
    if (!existing) {
      return { ok: false, error: "Credential not found", code: "NOT_FOUND" };
    }

    const updated = await prisma.credential.update({
      where: { id: existing.id },
      data: { name: parsed.data.name },
      select: {
        id: true,
        name: true,
        type: true,
        maskedHint: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    revalidatePath("/credentials");
    return { ok: true, data: toMaskedDto(updated) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not rename credential.",
      code: "INTERNAL",
    };
  }
}

export async function deleteCredentialAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const deleted = await prisma.credential.deleteMany({
      where: { id, userId },
    });

    if (deleted.count === 0) {
      return { ok: false, error: "Credential not found", code: "NOT_FOUND" };
    }

    revalidatePath("/credentials");
    return { ok: true, data: { id } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not delete credential.",
      code: "INTERNAL",
    };
  }
}

export async function testCredentialAction(
  id: string
): Promise<ActionResult<{ ok: boolean; message: string }>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const row = await prisma.credential.findFirst({
      where: { id, userId },
    });
    if (!row) {
      return { ok: false, error: "Credential not found", code: "NOT_FOUND" };
    }

    const payload = decryptCredentialPayload({
      encryptedPayload: row.encryptedPayload,
      iv: row.iv,
      authTag: row.authTag,
    });

    if (payload.type === "slack" && payload.mode === "bot_token") {
      const { response } = await safeFetchWithRedirects(
        "https://slack.com/api/auth.test",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${payload.secret}` },
        },
        6000
      );
      const data = (await response.json()) as { ok?: boolean; team?: string; error?: string };
      if (!response.ok || !data.ok) {
        return {
          ok: true,
          data: {
            ok: false,
            message: `Slack check failed: ${data.error ?? response.status}`,
          },
        };
      }
      return {
        ok: true,
        data: {
          ok: true,
          message: `Connected to Slack workspace${data.team ? ` (${data.team})` : ""}.`,
        },
      };
    }

    if (payload.type === "slack" && payload.mode === "webhook") {
      const parsed = new URL(payload.secret);
      if (parsed.protocol !== "https:") {
        return {
          ok: true,
          data: { ok: false, message: "Slack webhook URL must use HTTPS." },
        };
      }
      return {
        ok: true,
        data: { ok: true, message: "Decrypts cleanly and webhook URL is valid." },
      };
    }

    return {
      ok: true,
      data: {
        ok: true,
        message: "Decryption verified and required fields are present.",
      },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not test credential.",
      code: "INTERNAL",
    };
  }
}
