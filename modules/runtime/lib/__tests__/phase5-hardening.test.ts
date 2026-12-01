import { describe, expect, it, vi } from "vitest";
import { POST as hookPost } from "@/app/api/hooks/[agentId]/[secret]/route";
import { POST as uploadPost } from "@/app/api/knowledge/[kbId]/documents/route";
import { GET as cronGet } from "@/app/api/cron/tick/route";
import { executeEmailNode } from "@/modules/runtime/lib/app-executors";
import { assertSafeExternalUrlWithDns } from "@/modules/tools/lib/trim";

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(async () => null),
    },
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    agentWebhook: { findUnique: vi.fn(async () => null) },
    knowledgeBase: { findFirst: vi.fn(async () => null) },
    rateLimitBucket: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => undefined),
    },
  },
}));

describe("Phase 5 hardening across new routes and app nodes", () => {
  it("blocks SMTP SSRF to loopback, private, and link-local hosts", async () => {
    for (const host of ["127.0.0.1", "localhost", "169.254.169.254", "10.0.0.1"]) {
      await expect(
        executeEmailNode({
          data: {
            label: "Email",
            credentialId: "smtp-1",
            toTemplate: "alice@acme.com",
            subjectTemplate: "Hi",
            bodyTemplate: "Test",
            allowedRecipients: ["@acme.com"],
          },
          scope: {},
          userId: "u1",
          deps: {
            resolveCredential: async () => ({
              type: "smtp",
              host,
              port: 587,
              user: "u",
              pass: "p",
              from: "bot@acme.com",
            }),
            sendMail: async () => "should not send",
          },
        })
      ).rejects.toThrow(/blocked|private|loopback/i);
    }

    await expect(
      assertSafeExternalUrlWithDns("https://hooks.slack.com.internal/services/1")
    ).rejects.toThrow(/blocked/i);
  });

  it("enforces webhook content-type, 100 KB payload cap, and invalid secret rejection", async () => {
    const nonJsonReq = new Request("http://localhost/api/hooks/a1/s1", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hello",
    });
    const r1 = await hookPost(nonJsonReq, {
      params: Promise.resolve({ agentId: "a1", secret: "s1" }),
    });
    expect(r1.status).toBe(415);

    const huge = JSON.stringify({ data: "x".repeat(105 * 1024) });
    const hugeReq = new Request("http://localhost/api/hooks/a1/s1", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: huge,
    });
    const r2 = await hookPost(hugeReq, {
      params: Promise.resolve({ agentId: "a1", secret: "s1" }),
    });
    expect(r2.status).toBe(413);

    const badSecretReq = new Request("http://localhost/api/hooks/a1/wrong", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hello: true }),
    });
    const r3 = await hookPost(badSecretReq, {
      params: Promise.resolve({ agentId: "a1", secret: "wrong" }),
    });
    expect(r3.status).toBe(401);
  });

  it("enforces cron secret auth and knowledge upload auth", async () => {
    process.env.CRON_SECRET = "cron-secret-test-1234567890";
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/db";
    process.env.BETTER_AUTH_SECRET = "test-secret";
    process.env.GITHUB_CLIENT_ID = "id";
    process.env.GITHUB_CLIENT_SECRET = "sec";

    const cronNoAuth = await cronGet(
      new Request("http://localhost/api/cron/tick", {
        headers: { authorization: "Bearer wrong-secret" },
      })
    );
    expect(cronNoAuth.status).toBe(401);

    const uploadNoAuth = await uploadPost(
      new Request("http://localhost/api/knowledge/kb1/documents", {
        method: "POST",
      }),
      { params: Promise.resolve({ kbId: "kb1" }) }
    );
    expect(uploadNoAuth.status).toBe(401);
  });
});
