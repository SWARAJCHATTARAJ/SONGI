import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";
import {
  buildAgentExportPayload,
  previewImportedAgentJson,
} from "@/modules/agents/lib/export-import";
import {
  chunkText,
  extractDocumentText,
} from "@/modules/knowledge/lib/chunker";
import {
  executeEmailNode,
  executeHttpRequestNode,
  executeSlackNode,
  isRecipientAllowed,
  resolveForEachItems,
} from "@/modules/runtime/lib/app-executors";
import { compileWorkflowGraph } from "@/modules/runtime/lib/compile-workflow";
import { prepareMemoryMessages } from "@/modules/runtime/lib/run-agent-node";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import { agentNodeDataSchema, canvasStateSchema } from "@/modules/workflows/lib/schema";

describe("Knowledge extraction and chunking", () => {
  it("extracts txt/md and rejects fake PDF signatures", async () => {
    const mdText = await extractDocumentText({
      buffer: Buffer.from("# Title\n\nHello knowledge", "utf8"),
      filename: "notes.md",
      mimeType: "text/markdown",
    });
    expect(mdText).toContain("Hello knowledge");

    await expect(
      extractDocumentText({
        buffer: Buffer.from("NOT_A_PDF", "utf8"),
        filename: "bad.pdf",
        mimeType: "application/pdf",
      })
    ).rejects.toThrow(/Invalid PDF/);
  });

  it("chunks long text with overlap", () => {
    const long = Array.from({ length: 80 }, (_, i) => `Sentence number ${i}.`).join(
      " "
    );
    const chunks = chunkText(long, { chunkSize: 250, overlap: 50 });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.length <= 260)).toBe(true);
  });
});

describe("Conversation memory modes", () => {
  const history = Array.from({ length: 8 }, (_, idx) =>
    idx % 2 === 0
      ? new HumanMessage({
          content: `Turn ${idx}`,
          additional_kwargs: { fromMemory: true },
        })
      : new AIMessage({
          content: `Reply ${idx}`,
          additional_kwargs: { fromMemory: true },
        })
  );
  const current = new HumanMessage("Current question");

  it("drops prior memory in 'none' mode while keeping current turn", async () => {
    const nodeData = agentNodeDataSchema.parse({ memoryMode: "none" });
    const prepared = await prepareMemoryMessages({
      messages: [...history, current],
      data: nodeData,
    });
    expect(prepared).toHaveLength(1);
    expect(prepared[0]?.content).toBe("Current question");
  });

  it("keeps last N messages in 'last_n' mode", async () => {
    const nodeData = agentNodeDataSchema.parse({
      memoryMode: "last_n",
      memoryWindowSize: 3,
    });
    const prepared = await prepareMemoryMessages({
      messages: [...history, current],
      data: nodeData,
    });
    expect(prepared).toHaveLength(4); // 3 memory + 1 current
  });

  it("summarizes overflow messages in 'summary' mode", async () => {
    const nodeData = agentNodeDataSchema.parse({
      memoryMode: "summary",
      memoryWindowSize: 4,
    });
    const prepared = await prepareMemoryMessages({
      messages: [...history, current],
      data: nodeData,
      summarize: async () => "- User asked turns 0-4 cleanly.",
    });
    expect(prepared[0]?.getType()).toBe("system");
    expect(String(prepared[0]?.content)).toContain("User asked turns 0-4");
  });
});

describe("App nodes, allowlists, SSRF, and ForEach", () => {
  it("enforces email recipient allowlist and sends matching recipients", async () => {
    expect(
      isRecipientAllowed("Alice@Acme.com", ["@acme.com", "boss@other.org"])
    ).toBe(true);
    expect(isRecipientAllowed("attacker@evil.com", ["@acme.com"])).toBe(false);

    await expect(
      executeEmailNode({
        data: {
          label: "Email",
          credentialId: "c1",
          toTemplate: "attacker@evil.com",
          subjectTemplate: "Hi",
          bodyTemplate: "Body",
          allowedRecipients: ["@acme.com"],
        },
        scope: {},
        userId: "u1",
        deps: {
          dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
          resolveCredential: async () => ({
            type: "smtp",
            host: "smtp.example.com",
            port: 587,
            user: "u",
            pass: "p",
            from: "noreply@acme.com",
          }),
          sendMail: async () => "sent",
        },
      })
    ).rejects.toThrow(/allowlist/i);

    const ok = await executeEmailNode({
      data: {
        label: "Email",
        credentialId: "c1",
        toTemplate: "alice@acme.com",
        subjectTemplate: "Hi",
        bodyTemplate: "Body",
        allowedRecipients: ["@acme.com"],
      },
      scope: {},
      userId: "u1",
      deps: {
        dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
        resolveCredential: async () => ({
          type: "smtp",
          host: "smtp.example.com",
          port: 587,
          user: "u",
          pass: "p",
          from: "noreply@acme.com",
        }),
        sendMail: async ({ to }) => `Email sent to ${to}`,
      },
    });
    expect(ok).toBe("Email sent to alice@acme.com");
  });

  it("blocks private network URLs in HTTP Request node via SSRF guard", async () => {
    await expect(
      executeHttpRequestNode({
        data: {
          label: "HTTP",
          method: "GET",
          urlTemplate: "http://127.0.0.1:8080/secret",
          headers: {},
          bodyTemplate: "",
          timeoutMs: 5000,
        },
        scope: {},
        userId: "u1",
      })
    ).rejects.toThrow(/blocked|private|loopback/i);
  });

  it("executes Slack node with mocked credential and fetch", async () => {
    const out = await executeSlackNode({
      data: {
        label: "Slack",
        credentialId: "c-slack",
        channel: "#alerts",
        messageTemplate: "Hello {{ input }}",
      },
      scope: { input: "Songi" },
      userId: "u1",
      deps: {
        resolveCredential: async () => ({
          type: "slack",
          mode: "bot_token",
          secret: "xoxb-mock-token",
        }),
        safeFetch: async (url, init) => {
          expect(String(init?.body)).toContain("Hello Songi");
          return {
            response: new Response(JSON.stringify({ ok: true, ts: "123.45" }), {
              status: 200,
            }),
            finalUrl: new URL(url),
          };
        },
      },
    });
    expect(out).toContain("#alerts");
  });

  it("caps For Each items to 50 and compiles + runs Knowledge -> ForEach -> Tool workflow", async () => {
    const sixty = Array.from({ length: 60 }, (_, i) => `item-${i}`);
    expect(
      resolveForEachItems("{{ trigger.payload.items }}", {
        trigger: { type: "webhook", payload: { items: sixty } },
      }, 50)
    ).toHaveLength(50);

    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "kb-1",
          type: "knowledge",
          position: { x: 150, y: 0 },
          data: {
            label: "Docs",
            kbId: "kb-123",
            queryTemplate: "{{ input }}",
            topK: 2,
            scoreThreshold: 0.4,
          },
        },
        {
          id: "fe-1",
          type: "for_each",
          position: { x: 300, y: 0 },
          data: {
            label: "Each",
            listExpression: "{{ trigger.payload.nums }}",
            maxItems: 10,
          },
        },
        {
          id: "calc-1",
          type: "tool",
          position: { x: 450, y: -60 },
          data: {
            label: "Double",
            toolId: "calculator",
            inputMapping: { expression: "{{ item }} * 2" },
          },
        },
        { id: "end", type: "end", position: { x: 450, y: 80 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "start", target: "kb-1" },
        { id: "e2", source: "kb-1", target: "fe-1" },
        { id: "e3", source: "fe-1", sourceHandle: "item", target: "calc-1" },
        { id: "e4", source: "calc-1", target: "fe-1" },
        { id: "e5", source: "fe-1", sourceHandle: "done", target: "end" },
      ],
    });

    expect(validateCanvasGraph(canvas).valid).toBe(true);

    const compiled = compileWorkflowGraph(canvas, {
      userId: "user-1",
      collectedToolEvents: [],
      knowledgeSearchFn: async () => ({
        chunks: [
          {
            id: "c1",
            documentId: "d1",
            sourceName: "guide.md",
            chunkIndex: 0,
            content: "Multiply by two.",
            score: 0.91,
          },
        ],
        sources: ["guide.md"],
        context: "[1] guide.md\nMultiply by two.",
      }),
    });

    const result = await compiled.invoke({
      messages: [new HumanMessage("numbers")],
      trigger: { type: "webhook", payload: { nums: [3, 5] } },
    });

    expect(result.outputs["kb-1"]).toContain("guide.md");
    expect(result.lastOutput).toContain("6");
    expect(result.lastOutput).toContain("10");
  });
});

describe("Import & export sanitization", () => {
  it("strips credentialIds and auth headers on export and validates import preview", () => {
    const canvas = canvasStateSchema.parse({
      nodes: [
        { id: "s", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "a",
          type: "agent",
          position: { x: 100, y: 0 },
          data: { credentialId: "cred-secret-1" },
        },
        {
          id: "h",
          type: "http_request",
          position: { x: 200, y: 0 },
          data: {
            urlTemplate: "https://example.com",
            credentialId: "cred-bearer-2",
            headers: {
              Authorization: "Bearer super-secret",
              "Content-Type": "application/json",
            },
          },
        },
        { id: "e", type: "end", position: { x: 300, y: 0 }, data: {} },
      ],
      edges: [],
    });

    const exported = buildAgentExportPayload({
      name: "Shared Agent",
      description: "Test",
      welcomeMessage: "Hi",
      starterPrompts: ["Go"],
      canvas,
    });

    const serialized = JSON.stringify(exported);
    expect(serialized).not.toContain("cred-secret-1");
    expect(serialized).not.toContain("cred-bearer-2");
    expect(serialized).not.toContain("super-secret");
    expect(serialized).toContain("application/json");

    const preview = previewImportedAgentJson(serialized);
    expect(preview.valid).toBe(true);
    if (preview.valid) {
      expect(preview.nodeCount).toBe(4);
      expect(preview.payload.version).toBe(1);
    }

    expect(previewImportedAgentJson('{"version":99}').valid).toBe(false);
  });
});
