"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, type ActionResult } from "@/lib/action-result";
import { withUser } from "@/lib/session";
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
} from "@/modules/tools/lib/safe-fetch";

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
  return withUser("Could not load credentials.", async (userId) => {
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
  });
}

export async function createCredentialAction(
  rawInput: unknown
): Promise<ActionResult<MaskedCredentialDto>> {
  return withUser("Could not save credential.", async (userId) => {
    const parsed = createCredentialInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid credential input.");
    }

    if (
      parsed.data.payload.type === "slack" &&
      parsed.data.payload.mode === "webhook"
    ) {
      const parsedUrl = await assertSafeExternalUrlWithDns(
        parsed.data.payload.secret
      );
      if (parsedUrl.protocol !== "https:") {
        return fail("VALIDATION", "Slack webhook URL must use HTTPS.");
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
  });
}

export async function renameCredentialAction(
  rawInput: unknown
): Promise<ActionResult<MaskedCredentialDto>> {
  return withUser("Could not rename credential.", async (userId) => {
    const parsed = renameCredentialInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    const existing = await prisma.credential.findFirst({
      where: { id: parsed.data.id, userId },
      select: { id: true },
    });
    if (!existing) {
      return fail("NOT_FOUND", "Credential not found");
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
  });
}

export async function deleteCredentialAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  return withUser("Could not delete credential.", async (userId) => {
    const deleted = await prisma.credential.deleteMany({
      where: { id, userId },
    });

    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Credential not found");
    }

    revalidatePath("/credentials");
    return { ok: true, data: { id } };
  });
}

export async function testCredentialAction(
  id: string
): Promise<ActionResult<{ ok: boolean; message: string }>> {
  return withUser<{ ok: boolean; message: string }>("Could not test credential.", async (userId) => {
    const row = await prisma.credential.findFirst({
      where: { id, userId },
    });
    if (!row) {
      return fail("NOT_FOUND", "Credential not found");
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
  });
}
