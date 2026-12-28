import nodemailer from "nodemailer";
import { resolveOwnedCredential } from "@/modules/credentials/lib/resolve";
import type { CredentialPayload } from "@/modules/credentials/lib/types";
import {
  assertSafeExternalUrlWithDns,
  safeFetchWithRedirects,
  trimToolOutput,
  type DnsLookupFn,
} from "@/modules/tools/lib/safe-fetch";
import {
  evaluateTemplate,
  evaluateTemplateValue,
  type ExpressionScope,
} from "@/modules/workflows/lib/expressions";
import type {
  EmailNodeData,
  HttpRequestNodeData,
  SheetsNodeData,
  SlackNodeData,
} from "@/modules/workflows/lib/schema";

export type AppExecutorDeps = {
  resolveCredential?: (params: {
    credentialId: string;
    userId: string;
  }) => Promise<CredentialPayload>;
  safeFetch?: typeof safeFetchWithRedirects;
  dnsLookup?: DnsLookupFn;
  sendMail?: (params: {
    host: string;
    port: number;
    user: string;
    pass: string;
    from: string;
    to: string;
    subject: string;
    text: string;
  }) => Promise<string>;
};

export function isRecipientAllowed(
  recipient: string,
  allowlist: string[]
): boolean {
  const email = recipient.trim().toLowerCase();
  if (!email || !email.includes("@")) return false;
  const domain = email.split("@")[1] ?? "";
  if (!domain) return false;

  for (const rawRule of allowlist) {
    const rule = rawRule.trim().toLowerCase();
    if (!rule) continue;
    if (rule.startsWith("@")) {
      if (domain === rule.slice(1)) return true;
    } else if (email === rule) {
      return true;
    }
  }
  return false;
}

export async function executeSlackNode(params: {
  data: SlackNodeData;
  scope: ExpressionScope;
  userId: string;
  signal?: AbortSignal;
  deps?: AppExecutorDeps;
}): Promise<string> {
  const { data, scope, userId, signal, deps } = params;
  const resolveCred = deps?.resolveCredential ?? resolveOwnedCredential;
  const safeFetch = deps?.safeFetch ?? safeFetchWithRedirects;

  if (!data.credentialId) {
    throw new Error("Slack node requires a Slack credential.");
  }
  const cred = await resolveCred({ credentialId: data.credentialId, userId });
  if (cred.type !== "slack") {
    throw new Error("Selected credential is not a Slack credential.");
  }

  const text = evaluateTemplate(data.messageTemplate, scope).trim();
  if (!text) {
    throw new Error("Slack message text evaluated to empty.");
  }

  if (cred.mode === "webhook") {
    const { response: res } = await safeFetch(cred.secret, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
    });
    const body = await res.text();
    if (!res.ok) {
      throw new Error(`Slack webhook returned HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    return trimToolOutput(`Slack webhook sent (${res.status}): ${body || "ok"}`);
  }

  const channel = evaluateTemplate(data.channel, scope).trim();
  if (!channel) {
    throw new Error("Slack channel is required for Bot Token mode.");
  }

  const { response: res } = await safeFetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${cred.secret}`,
    },
    body: JSON.stringify({ channel, text }),
    signal,
  });

  const json = (await res.json()) as { ok?: boolean; error?: string; ts?: string };
  if (!res.ok || !json.ok) {
    throw new Error(`Slack API error: ${json.error ?? `HTTP ${res.status}`}`);
  }

  return `Slack message posted to ${channel} (ts: ${json.ts ?? "ok"})`;
}

export async function executeEmailNode(params: {
  data: EmailNodeData;
  scope: ExpressionScope;
  userId: string;
  deps?: AppExecutorDeps;
}): Promise<string> {
  const { data, scope, userId, deps } = params;
  const resolveCred = deps?.resolveCredential ?? resolveOwnedCredential;

  if (!data.credentialId) {
    throw new Error("Email node requires an SMTP credential.");
  }
  if (data.allowedRecipients.length === 0) {
    throw new Error("Email node requires a non-empty recipient allowlist.");
  }

  const to = evaluateTemplate(data.toTemplate, scope).trim();
  if (!isRecipientAllowed(to, data.allowedRecipients)) {
    throw new Error(
      `Recipient "${to || "(empty)"}" is not on this node's allowlist.`
    );
  }

  const cred = await resolveCred({ credentialId: data.credentialId, userId });
  if (cred.type !== "smtp") {
    throw new Error("Selected credential is not an SMTP credential.");
  }

  // SSRF guard: ensure SMTP host is public and not loopback/private/metadata
  await assertSafeExternalUrlWithDns(
    `https://${cred.host}:${cred.port}`,
    deps?.dnsLookup
  );

  const subject = evaluateTemplate(data.subjectTemplate, scope).trim() || "Songi notification";
  const text = evaluateTemplate(data.bodyTemplate, scope);

  if (deps?.sendMail) {
    return deps.sendMail({
      host: cred.host,
      port: cred.port,
      user: cred.user,
      pass: cred.pass,
      from: cred.from,
      to,
      subject,
      text,
    });
  }

  const transporter = nodemailer.createTransport({
    host: cred.host,
    port: cred.port,
    secure: cred.port === 465,
    auth: { user: cred.user, pass: cred.pass },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const info = await transporter.sendMail({
    from: cred.from,
    to,
    subject,
    text,
  });

  return `Email sent to ${to} (messageId: ${info.messageId ?? "ok"})`;
}

export async function executeSheetsNode(params: {
  data: SheetsNodeData;
  scope: ExpressionScope;
  userId: string;
  signal?: AbortSignal;
  deps?: AppExecutorDeps;
}): Promise<string> {
  const { data, scope, userId, signal, deps } = params;
  const resolveCred = deps?.resolveCredential ?? resolveOwnedCredential;
  const safeFetch = deps?.safeFetch ?? safeFetchWithRedirects;

  if (!data.credentialId) {
    throw new Error("Google Sheets node requires a Google Sheets credential.");
  }
  const spreadsheetId = evaluateTemplate(data.spreadsheetId, scope).trim();
  const range = evaluateTemplate(data.range, scope).trim();
  if (!spreadsheetId || !range) {
    throw new Error("Spreadsheet ID and range are required.");
  }

  const cred = await resolveCred({ credentialId: data.credentialId, userId });
  if (cred.type !== "google_sheets") {
    throw new Error("Selected credential is not a Google Sheets credential.");
  }

  const evaluated = evaluateTemplateValue(data.valuesTemplate, scope);
  let rowValues: string[];
  if (Array.isArray(evaluated)) {
    rowValues = evaluated.map((v) => String(v ?? ""));
  } else if (typeof evaluated === "string") {
    try {
      const parsed = JSON.parse(evaluated);
      rowValues = Array.isArray(parsed)
        ? parsed.map((v) => String(v ?? ""))
        : [evaluated];
    } catch {
      rowValues = [evaluated];
    }
  } else {
    rowValues = [String(evaluated ?? "")];
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

  const { response: res } = await safeFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cred.accessToken}`,
    },
    body: JSON.stringify({ values: [rowValues] }),
    signal,
  });

  const body = await res.text();
  if (!res.ok) {
    throw new Error(`Google Sheets API HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  return trimToolOutput(body || "Appended row to Google Sheets.");
}

export async function executeHttpRequestNode(params: {
  data: HttpRequestNodeData;
  scope: ExpressionScope;
  userId: string;
  signal?: AbortSignal;
  deps?: AppExecutorDeps;
}): Promise<string> {
  const { data, scope, userId, signal, deps } = params;
  const resolveCred = deps?.resolveCredential ?? resolveOwnedCredential;
  const safeFetch = deps?.safeFetch ?? safeFetchWithRedirects;

  const url = evaluateTemplate(data.urlTemplate, scope).trim();
  if (!url) {
    throw new Error("HTTP Request URL is required.");
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(data.headers)) {
    headers[k] = evaluateTemplate(v, scope);
  }

  if (data.credentialId) {
    const cred = await resolveCred({ credentialId: data.credentialId, userId });
    if (cred.type === "bearer") {
      headers["Authorization"] = `Bearer ${cred.token}`;
    } else if (cred.type === "api_key") {
      headers["Authorization"] = `Bearer ${cred.apiKey}`;
    } else if (cred.type === "basic") {
      const encoded = Buffer.from(`${cred.username}:${cred.password}`, "utf8").toString(
        "base64"
      );
      headers["Authorization"] = `Basic ${encoded}`;
    }
  }

  const hasBody =
    data.method !== "GET" &&
    data.method !== "DELETE" &&
    data.bodyTemplate.trim().length > 0;
  const body = hasBody ? evaluateTemplate(data.bodyTemplate, scope) : undefined;
  if (hasBody && !headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = "application/json";
  }

  const { response: res } = await safeFetch(url, {
    method: data.method,
    headers,
    body,
    signal,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${trimToolOutput(text)}`);
  }
  return trimToolOutput(text);
}

export function resolveForEachItems(
  listExpression: string,
  scope: ExpressionScope,
  maxItems: number
): unknown[] {
  const cap = Math.max(1, Math.min(50, maxItems));
  const raw = evaluateTemplateValue(listExpression, scope);
  let items: unknown[] = [];

  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = trimmed
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
      }
    } else if (trimmed.length > 0) {
      items = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
  } else if (raw !== undefined && raw !== null) {
    items = [raw];
  }

  return items.slice(0, cap);
}
