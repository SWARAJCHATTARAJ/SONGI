import "server-only";

import crypto from "node:crypto";
import { getEnv } from "@/lib/env";
import {
  credentialPayloadSchema,
  type CredentialPayload,
} from "./types";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export function getMasterEncryptionKey(): Buffer {
  const raw = getEnv().CREDENTIALS_KEY;
  if (!raw) {
    throw new Error(
      "CREDENTIALS_KEY is not configured. Set a base64-encoded 32-byte key in .env."
    );
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error("CREDENTIALS_KEY must decode to exactly 32 bytes.");
  }
  return buf;
}

export function encryptCredentialPayload(
  payload: CredentialPayload,
  key: Buffer = getMasterEncryptionKey()
): { encryptedPayload: string; iv: string; authTag: string } {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedPayload: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptCredentialPayload(
  record: {
    encryptedPayload: string;
    iv: string;
    authTag: string;
  },
  key: Buffer = getMasterEncryptionKey()
): CredentialPayload {
  const iv = Buffer.from(record.iv, "base64");
  const authTag = Buffer.from(record.authTag, "base64");
  const encrypted = Buffer.from(record.encryptedPayload, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");

  return credentialPayloadSchema.parse(JSON.parse(decrypted));
}

export function maskSecretValue(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }
  if (trimmed.length <= 8) {
    return `••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

export function buildMaskedHint(payload: CredentialPayload): string {
  switch (payload.type) {
    case "api_key":
      return maskSecretValue(payload.apiKey);
    case "bearer":
      return maskSecretValue(payload.token);
    case "basic":
      return `${payload.username}:••••`;
    case "slack":
      return `${payload.mode}: ${maskSecretValue(payload.secret)}`;
    case "smtp":
      return `${payload.host}:${payload.port} (${payload.from})`;
    case "google_sheets":
      return maskSecretValue(payload.accessToken);
  }
}
