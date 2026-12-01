import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  hashWebhookSecret,
  verifyCronSecret,
  verifyWebhookSecret,
} from "@/modules/runtime/lib/triggers";
import {
  createCredentialAction,
  listCredentialsAction,
  renameCredentialAction,
  testCredentialAction,
} from "@/modules/credentials/actions";
import { encryptCredentialPayload } from "@/modules/credentials/lib/crypto";

const TEST_KEY = Buffer.alloc(32, 7);

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(async () => ({ user: { id: "user-1" } })),
    },
  },
}));

const storedSecretPlaintext = "super-secret-api-key-987654321";
const storedCipher = encryptCredentialPayload(
  { type: "api_key", apiKey: storedSecretPlaintext },
  TEST_KEY
);

vi.mock("@/lib/db", () => ({
  prisma: {
    credential: {
      findMany: vi.fn(async () => [
        {
          id: "cred-1",
          name: "My Groq Key",
          type: "api_key",
          maskedHint: "sup••••4321",
          createdAt: new Date("2026-12-01T00:00:00Z"),
          updatedAt: new Date("2026-12-01T00:00:00Z"),
        },
      ]),
      findFirst: vi.fn(async () => ({
        id: "cred-1",
        userId: "user-1",
        name: "My Groq Key",
        type: "api_key",
        encryptedPayload: storedCipher.encryptedPayload,
        iv: storedCipher.iv,
        authTag: storedCipher.authTag,
        maskedHint: "sup••••4321",
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
      })),
      create: vi.fn(async () => ({
        id: "cred-2",
        name: "Created Key",
        type: "api_key",
        maskedHint: "sup••••4321",
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
      })),
      update: vi.fn(async () => ({
        id: "cred-1",
        name: "Renamed Key",
        type: "api_key",
        maskedHint: "sup••••4321",
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
      })),
    },
  },
}));

function walkTsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === ".git"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("Step 5 security invariants", () => {
  it("verifies webhook and cron secrets with timing-safe comparison", () => {
    const hash = hashWebhookSecret("hook-secret-abc");
    expect(verifyWebhookSecret("hook-secret-abc", hash)).toBe(true);
    expect(verifyWebhookSecret("hook-secret-abd", hash)).toBe(false);
    expect(verifyWebhookSecret("short", hash)).toBe(false);
    expect(verifyWebhookSecret("", hash)).toBe(false);

    const expectedCron = "cron-secret-value-xyz";
    expect(
      verifyCronSecret(
        new Request("http://localhost/api/cron/tick", {
          headers: { authorization: `Bearer ${expectedCron}` },
        }),
        expectedCron
      )
    ).toBe(true);
    expect(
      verifyCronSecret(
        new Request("http://localhost/api/cron/tick", {
          headers: { "x-cron-secret": expectedCron },
        }),
        expectedCron
      )
    ).toBe(true);
    expect(
      verifyCronSecret(
        new Request("http://localhost/api/cron/tick", {
          headers: { authorization: "Bearer wrong-length" },
        }),
        expectedCron
      )
    ).toBe(false);
    expect(
      verifyCronSecret(
        new Request("http://localhost/api/cron/tick"),
        expectedCron
      )
    ).toBe(false);
    expect(
      verifyCronSecret(
        new Request("http://localhost/api/cron/tick", {
          headers: { authorization: `Bearer ${expectedCron}` },
        }),
        undefined
      )
    ).toBe(false);
  });

  it("never exposes plaintext credentials or cipher fields in credential responses", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/db";
    process.env.BETTER_AUTH_SECRET = "test-secret";
    process.env.GITHUB_CLIENT_ID = "id";
    process.env.GITHUB_CLIENT_SECRET = "sec";
    process.env.CREDENTIALS_KEY = TEST_KEY.toString("base64");

    const listed = await listCredentialsAction();
    const created = await createCredentialAction({
      name: "Created Key",
      payload: { type: "api_key", apiKey: storedSecretPlaintext },
    });
    const renamed = await renameCredentialAction({
      id: "cred-1",
      name: "Renamed Key",
    });
    const tested = await testCredentialAction("cred-1");

    for (const res of [listed, created, renamed, tested]) {
      const json = JSON.stringify(res);
      expect(json).not.toContain(storedSecretPlaintext);
      expect(json).not.toContain("encryptedPayload");
      expect(json).not.toContain("authTag");
      expect(json).not.toContain(storedCipher.encryptedPayload);
    }
  });

  it("keeps decrypt and secret-reading modules out of client components", () => {
    const repoRoot = path.resolve(import.meta.dirname, "../../../..");
    const files = [
      ...walkTsFiles(path.join(repoRoot, "app")),
      ...walkTsFiles(path.join(repoRoot, "components")),
      ...walkTsFiles(path.join(repoRoot, "modules")),
    ];

    const forbiddenImports = [
      "@/lib/env",
      "@/lib/db",
      "@/lib/auth",
      "@/modules/credentials/lib/crypto",
      "@/modules/credentials/lib/resolve",
      "@/modules/tools/github/token",
      "@/modules/runtime/lib/llm-factory",
      "@/modules/runtime/lib/list-models",
    ];

    const clientFiles = files.filter((file) => {
      const text = fs.readFileSync(file, "utf8");
      return /^\s*["']use client["']/.test(text);
    });
    expect(clientFiles.length).toBeGreaterThan(5);

    for (const file of clientFiles) {
      const text = fs.readFileSync(file, "utf8");
      for (const imp of forbiddenImports) {
        expect(text, `${file} must not import ${imp}`).not.toContain(imp);
      }
      expect(text, `${file} must not call decryptCredentialPayload`).not.toContain(
        "decryptCredentialPayload"
      );
    }

    const serverOnlyTargets = [
      "lib/env.ts",
      "lib/db.ts",
      "lib/auth.ts",
      "modules/credentials/lib/crypto.ts",
      "modules/credentials/lib/resolve.ts",
      "modules/tools/github/token.ts",
      "modules/runtime/lib/llm-factory.ts",
      "modules/runtime/lib/list-models.ts",
      "modules/runtime/lib/triggers.ts",
      "modules/knowledge/lib/embeddings.ts",
    ];
    for (const rel of serverOnlyTargets) {
      const text = fs.readFileSync(path.join(repoRoot, rel), "utf8");
      expect(text, `${rel} must import "server-only"`).toContain(
        'import "server-only"'
      );
    }
  });
});
