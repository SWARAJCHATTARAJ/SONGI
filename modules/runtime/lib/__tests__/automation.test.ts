import crypto from "node:crypto";
import { HumanMessage } from "@langchain/core/messages";
import { describe, expect, it, vi } from "vitest";
import {
  buildMaskedHint,
  decryptCredentialPayload,
  encryptCredentialPayload,
} from "@/modules/credentials/lib/crypto";
import { compileWorkflowGraph } from "@/modules/runtime/lib/compile-workflow";
import { sanitizeAndTrimRunText } from "@/modules/runtime/lib/run-history";
import {
  computeNextRunAt,
  generateWebhookSecret,
  hashWebhookSecret,
  isValidCronAndTimezone,
  verifyWebhookSecret,
} from "@/modules/runtime/lib/triggers";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import {
  evaluateTemplate,
  evaluateTemplateValue,
  validateExpressionTemplate,
} from "@/modules/workflows/lib/expressions";
import { canvasStateSchema } from "@/modules/workflows/lib/schema";

describe("Safe workflow expressions", () => {
  it("resolves nested paths and built-in helpers", () => {
    const scope = {
      input: "hello",
      lastOutput: "world",
      outputs: { researcher: "Alpha Note" },
      trigger: {
        type: "webhook",
        payload: {
          email: "Friend@Example.com",
          tags: ["ai", "agents", "v2"],
          meta: { ok: true },
        },
      },
    };

    expect(
      evaluateTemplate("To: {{ trigger.payload.email | lower }}", scope)
    ).toBe("To: friend@example.com");
    expect(evaluateTemplate("{{ outputs.researcher | upper }}", scope)).toBe(
      "ALPHA NOTE"
    );
    expect(
      evaluateTemplate('Tags: {{ trigger.payload.tags | join(", ") }}', scope)
    ).toBe("Tags: ai, agents, v2");
    expect(evaluateTemplate("{{ trigger.payload.meta | json }}", scope)).toBe(
      '{"ok":true}'
    );
    expect(evaluateTemplateValue("{{ trigger.payload.tags }}", scope)).toEqual([
      "ai",
      "agents",
      "v2",
    ]);
  });

  it("blocks prototype pollution and arbitrary code execution", () => {
    const bad1 = validateExpressionTemplate("{{ __proto__.polluted }}");
    const bad2 = validateExpressionTemplate("{{ constructor.constructor('x') }}");
    const bad3 = validateExpressionTemplate("{{ eval(input) }}");
    const bad4 = validateExpressionTemplate("{{ input; process.exit(1) }}");
    const bad5 = validateExpressionTemplate("{{ unclosed ");

    expect(bad1.valid).toBe(false);
    expect(bad2.valid).toBe(false);
    expect(bad3.valid).toBe(false);
    expect(bad4.valid).toBe(false);
    expect(bad5.valid).toBe(false);

    expect(evaluateTemplate("{{ __proto__.polluted }}", { input: "ok" })).toBe(
      ""
    );
  });
});

describe("AES-256-GCM credentials encryption", () => {
  it("encrypts and decrypts payloads with per-record IV and rejects tampering", () => {
    const key = crypto.randomBytes(32);
    const wrongKey = crypto.randomBytes(32);

    const enc1 = encryptCredentialPayload(
      { type: "api_key", apiKey: "gsk_super_secret_123456" },
      key
    );
    const enc2 = encryptCredentialPayload(
      { type: "api_key", apiKey: "gsk_super_secret_123456" },
      key
    );

    expect(enc1.iv).not.toBe(enc2.iv);
    expect(decryptCredentialPayload(enc1, key)).toEqual({
      type: "api_key",
      apiKey: "gsk_super_secret_123456",
    });

    expect(() => decryptCredentialPayload(enc1, wrongKey)).toThrow();
    expect(() =>
      decryptCredentialPayload(
        { ...enc1, authTag: Buffer.alloc(16, 1).toString("base64") },
        key
      )
    ).toThrow();

    const hint = buildMaskedHint({
      type: "api_key",
      apiKey: "gsk_super_secret_123456",
    });
    expect(hint).not.toContain("super_secret");
    expect(hint).toContain("3456");
  });
});

describe("Triggers and run sanitization", () => {
  it("generates high-entropy webhook secrets and verifies SHA-256 hashes safely", () => {
    const secret = generateWebhookSecret();
    expect(secret.length).toBeGreaterThanOrEqual(40);
    const hash = hashWebhookSecret(secret);
    expect(verifyWebhookSecret(secret, hash)).toBe(true);
    expect(verifyWebhookSecret(`${secret}x`, hash)).toBe(false);
  });

  it("validates cron expressions and Asia/Kolkata timezone", () => {
    const valid = isValidCronAndTimezone("0 9 * * *", "Asia/Kolkata");
    expect(valid.valid).toBe(true);
    const next = computeNextRunAt(
      "0 * * * *",
      "Asia/Kolkata",
      new Date("2026-01-01T00:00:00Z")
    );
    expect(next.getTime()).toBeGreaterThan(
      new Date("2026-01-01T00:00:00Z").getTime()
    );

    expect(isValidCronAndTimezone("not cron", "Asia/Kolkata").valid).toBe(false);
    expect(isValidCronAndTimezone("0 9 * * *", "Mars/Phobos").valid).toBe(
      false
    );
  });

  it("redacts secrets and caps stored run fields to 20 KB", () => {
    const sanitized = sanitizeAndTrimRunText(
      "Header Bearer abcdefghijklmnop and sk-secret1234567890"
    );
    expect(sanitized).not.toContain("abcdefghijklmnop");
    expect(sanitized).not.toContain("sk-secret1234567890");
    expect(sanitized).toContain("[REDACTED]");

    const huge = "a".repeat(30_000);
    const trimmed = sanitizeAndTrimRunText(huge);
    expect(trimmed.length).toBeLessThan(21_000);
    expect(trimmed).toContain("[Trimmed to 20 KB]");
  });
});

describe("Trigger validation and error branch routing", () => {
  it("enforces exactly one entry node (Start or Trigger)", () => {
    const triggerWorkflow = canvasStateSchema.parse({
      nodes: [
        {
          id: "trig-1",
          type: "trigger",
          position: { x: 0, y: 0 },
          data: {
            label: "Webhook",
            triggerType: "webhook",
          },
        },
        {
          id: "tool-1",
          type: "tool",
          position: { x: 150, y: 0 },
          data: {
            label: "Calc",
            toolId: "calculator",
            inputMapping: { expression: "1 + 1" },
          },
        },
        {
          id: "end-1",
          type: "end",
          position: { x: 300, y: 0 },
          data: { label: "End" },
        },
      ],
      edges: [
        { id: "e1", source: "trig-1", target: "tool-1" },
        { id: "e2", source: "tool-1", target: "end-1" },
      ],
    });

    expect(validateCanvasGraph(triggerWorkflow).valid).toBe(true);

    const bothEntries = canvasStateSchema.parse({
      nodes: [
        {
          id: "start-1",
          type: "start",
          position: { x: 0, y: 0 },
          data: { label: "Start" },
        },
        {
          id: "trig-1",
          type: "trigger",
          position: { x: 0, y: 100 },
          data: { label: "Webhook", triggerType: "webhook" },
        },
        {
          id: "end-1",
          type: "end",
          position: { x: 300, y: 0 },
          data: { label: "End" },
        },
      ],
      edges: [
        { id: "e1", source: "start-1", target: "end-1" },
        { id: "e2", source: "trig-1", target: "end-1" },
      ],
    });

    const bothRes = validateCanvasGraph(bothEntries);
    expect(bothRes.valid).toBe(false);
  });

  it("retries failed tool calls and routes to connected error branch with error text", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new Error("Upstream connection refused")
    );

    const canvas = canvasStateSchema.parse({
      nodes: [
        {
          id: "trig-1",
          type: "trigger",
          position: { x: 0, y: 0 },
          data: { label: "Hook", triggerType: "webhook" },
        },
        {
          id: "tool-1",
          type: "tool",
          position: { x: 200, y: 0 },
          data: {
            label: "Calc",
            toolId: "calculator",
            inputMapping: { expression: "invalid((" },
            retryCount: 1,
            retryBackoffMs: 100,
            timeoutMs: 5000,
          },
        },
        {
          id: "end-ok",
          type: "end",
          position: { x: 400, y: -60 },
          data: { label: "Done" },
        },
        {
          id: "err-tool",
          type: "tool",
          position: { x: 400, y: 80 },
          data: {
            label: "Fallback",
            toolId: "calculator",
            inputMapping: { expression: "2 + 2" },
          },
        },
        {
          id: "end-err",
          type: "end",
          position: { x: 600, y: 80 },
          data: { label: "ErrDone" },
        },
      ],
      edges: [
        { id: "e1", source: "trig-1", target: "tool-1" },
        { id: "e2", source: "tool-1", target: "end-ok" },
        {
          id: "e3",
          source: "tool-1",
          sourceHandle: "error",
          target: "err-tool",
          label: "error",
        },
        { id: "e4", source: "err-tool", target: "end-err" },
      ],
    });

    const nodeRuns: Array<{ nodeId: string; status: string; error?: string }> =
      [];
    const graph = compileWorkflowGraph(canvas, {
      userId: "user-1",
      collectedToolEvents: [],
      onNodeRun: (entry) => {
        nodeRuns.push({
          nodeId: entry.nodeId,
          status: entry.status,
          error: entry.error,
        });
      },
    });

    const res = await graph.invoke({
      messages: [new HumanMessage("run")],
      lastOutput: "",
      outputs: {},
      trigger: { type: "webhook", payload: { ok: true } },
      error: "",
      loopCounts: {},
      supervisorSteps: {},
      routeDecisions: {},
      approvalDecisions: {},
      nodeExecutions: 0,
    });

    expect(res.error).toBeTruthy();
    expect(nodeRuns.some((n) => n.nodeId === "tool-1" && n.status === "failed")).toBe(
      true
    );
    expect(
      nodeRuns.some((n) => n.nodeId === "err-tool" && n.status === "completed")
    ).toBe(true);
    vi.restoreAllMocks();
  });
});
