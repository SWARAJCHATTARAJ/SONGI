import "server-only";

import { prisma } from "@/lib/db";
import { decryptCredentialPayload } from "./crypto";
import type { CredentialPayload } from "./types";

export async function resolveOwnedCredential(params: {
  credentialId: string;
  userId: string;
}): Promise<CredentialPayload> {
  const row = await prisma.credential.findFirst({
    where: {
      id: params.credentialId,
      userId: params.userId,
    },
  });

  if (!row) {
    throw new Error("Credential not found or access denied.");
  }

  return decryptCredentialPayload({
    encryptedPayload: row.encryptedPayload,
    iv: row.iv,
    authTag: row.authTag,
  });
}

export async function resolveLlmApiKeyFromCredential(params: {
  credentialId?: string;
  userId: string;
}): Promise<string | undefined> {
  if (!params.credentialId) return undefined;
  const payload = await resolveOwnedCredential({
    credentialId: params.credentialId,
    userId: params.userId,
  });

  if (payload.type === "api_key") return payload.apiKey;
  if (payload.type === "bearer") return payload.token;
  throw new Error(
    `Credential of type "${payload.type}" cannot be used as an LLM API key.`
  );
}
