"use client";

import { useState } from "react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ExpressionErrorNote,
  VariablePicker,
} from "@/modules/builder/components/variable-picker";
import type { FlowNode } from "@/modules/builder/lib/serialize";
import { useCredentials } from "@/modules/credentials/hooks/use-credentials";
import { useKnowledgeBases } from "@/modules/knowledge/hooks/use-knowledge";
import {
  emailNodeDataSchema,
  forEachNodeDataSchema,
  httpRequestNodeDataSchema,
  knowledgeNodeDataSchema,
  sheetsNodeDataSchema,
  slackNodeDataSchema,
} from "@/modules/workflows/lib/schema";

export function AppNodeSettings({
  node,
  onChange,
}: {
  node: FlowNode;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const credentialsQuery = useCredentials();
  const kbQuery = useKnowledgeBases();
  const credentials = credentialsQuery.data ?? [];
  const kbs = kbQuery.data ?? [];

  const [newRule, setNewRule] = useState("");

  if (node.type === "knowledge") {
    const parsed = knowledgeNodeDataSchema.safeParse(node.data);
    const data = parsed.success ? parsed.data : knowledgeNodeDataSchema.parse({});

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Node name</Label>
          <Input
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Knowledge base</Label>
          <Select
            value={data.kbId}
            onValueChange={(val) => {
              if (val) onChange({ kbId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="Choose a knowledge base" />
            </SelectTrigger>
            <SelectContent>
              {kbs.map((kb) => (
                <SelectItem key={kb.id} value={kb.id}>
                  {kb.name} ({kb.documents.length} docs)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Query template</Label>
          <Input
            value={data.queryTemplate}
            onChange={(e) => onChange({ queryTemplate: e.target.value })}
            className="font-mono text-xs"
          />
          <VariablePicker
            nodeId={node.id}
            onInsert={(expr) =>
              onChange({ queryTemplate: `${data.queryTemplate}${expr}` })
            }
          />
          <ExpressionErrorNote value={data.queryTemplate} />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-extrabold">Top K</Label>
            <Input
              type="number"
              min={1}
              max={10}
              value={data.topK}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 1) {
                  onChange({ topK: Math.min(10, Math.round(n)) });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-extrabold">Min similarity</Label>
            <Input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={data.scoreThreshold}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 0 && n <= 1) {
                  onChange({ scoreThreshold: n });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    );
  }

  if (node.type === "slack") {
    const parsed = slackNodeDataSchema.safeParse(node.data);
    const data = parsed.success ? parsed.data : slackNodeDataSchema.parse({});
    const slackCreds = credentials.filter((c) => c.type === "slack");

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Node name</Label>
          <Input
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Slack credential</Label>
          <Select
            value={data.credentialId}
            onValueChange={(val) => {
              if (val) onChange({ credentialId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="Choose Slack credential" />
            </SelectTrigger>
            <SelectContent>
              {slackCreds.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.maskedHint})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Channel (for bot token)</Label>
          <Input
            value={data.channel}
            onChange={(e) => onChange({ channel: e.target.value })}
            placeholder="#general"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Message</Label>
          <Textarea
            rows={4}
            value={data.messageTemplate}
            onChange={(e) => onChange({ messageTemplate: e.target.value })}
            className="font-mono text-xs"
          />
          <VariablePicker
            nodeId={node.id}
            onInsert={(expr) =>
              onChange({ messageTemplate: `${data.messageTemplate}${expr}` })
            }
          />
          <ExpressionErrorNote value={data.messageTemplate} />
        </div>
      </div>
    );
  }

  if (node.type === "email") {
    const parsed = emailNodeDataSchema.safeParse(node.data);
    const data = parsed.success ? parsed.data : emailNodeDataSchema.parse({});
    const smtpCreds = credentials.filter((c) => c.type === "smtp");

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Node name</Label>
          <Input
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">SMTP credential</Label>
          <Select
            value={data.credentialId}
            onValueChange={(val) => {
              if (val) onChange({ credentialId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="Choose SMTP credential" />
            </SelectTrigger>
            <SelectContent>
              {smtpCreds.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.maskedHint})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">To email</Label>
          <Input
            value={data.toTemplate}
            onChange={(e) => onChange({ toTemplate: e.target.value })}
            placeholder="{{ trigger.payload.email }}"
            className="font-mono text-xs"
          />
          <ExpressionErrorNote value={data.toTemplate} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">
            Allowed recipients (required)
          </Label>
          <div className="flex gap-1.5">
            <Input
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              placeholder="you@domain.com or @domain.com"
              className="h-8 font-mono text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const rule = newRule.trim();
                if (!rule) return;
                onChange({
                  allowedRecipients: [...data.allowedRecipients, rule],
                });
                setNewRule("");
              }}
            >
              <AppIcon icon={Add01Icon} className="size-3.5" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.allowedRecipients.map((rule, idx) => (
              <Button
                key={`${rule}-${idx}`}
                type="button"
                size="xs"
                variant="outline"
                onClick={() =>
                  onChange({
                    allowedRecipients: data.allowedRecipients.filter(
                      (_, i) => i !== idx
                    ),
                  })
                }
              >
                <span className="font-mono">{rule}</span>
                <AppIcon icon={Delete02Icon} className="size-3" />
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Subject</Label>
          <Input
            value={data.subjectTemplate}
            onChange={(e) => onChange({ subjectTemplate: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Body</Label>
          <Textarea
            rows={4}
            value={data.bodyTemplate}
            onChange={(e) => onChange({ bodyTemplate: e.target.value })}
            className="font-mono text-xs"
          />
          <VariablePicker
            nodeId={node.id}
            onInsert={(expr) =>
              onChange({ bodyTemplate: `${data.bodyTemplate}${expr}` })
            }
          />
        </div>
      </div>
    );
  }

  if (node.type === "sheets") {
    const parsed = sheetsNodeDataSchema.safeParse(node.data);
    const data = parsed.success ? parsed.data : sheetsNodeDataSchema.parse({});
    const sheetCreds = credentials.filter((c) => c.type === "google_sheets");

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Node name</Label>
          <Input
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">
            Google Sheets credential
          </Label>
          <Select
            value={data.credentialId}
            onValueChange={(val) => {
              if (val) onChange({ credentialId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="Choose Google Sheets credential" />
            </SelectTrigger>
            <SelectContent>
              {sheetCreds.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.maskedHint})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Spreadsheet ID</Label>
          <Input
            value={data.spreadsheetId}
            onChange={(e) => onChange({ spreadsheetId: e.target.value })}
            className="font-mono text-xs"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Range</Label>
          <Input
            value={data.range}
            onChange={(e) => onChange({ range: e.target.value })}
            placeholder="Sheet1!A:Z"
            className="font-mono text-xs"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Row values JSON</Label>
          <Textarea
            rows={3}
            value={data.valuesTemplate}
            onChange={(e) => onChange({ valuesTemplate: e.target.value })}
            className="font-mono text-xs"
          />
          <ExpressionErrorNote value={data.valuesTemplate} />
        </div>
      </div>
    );
  }

  if (node.type === "http_request") {
    const parsed = httpRequestNodeDataSchema.safeParse(node.data);
    const data = parsed.success
      ? parsed.data
      : httpRequestNodeDataSchema.parse({});
    const authCreds = credentials.filter(
      (c) => c.type === "api_key" || c.type === "bearer" || c.type === "basic"
    );

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Node name</Label>
          <Input
            value={data.label}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-extrabold">Method</Label>
            <Select
              value={data.method}
              onValueChange={(val) => {
                if (
                  val === "GET" ||
                  val === "POST" ||
                  val === "PUT" ||
                  val === "PATCH" ||
                  val === "DELETE"
                ) {
                  onChange({ method: val });
                }
              }}
            >
              <SelectTrigger size="sm" className="w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GET">GET</SelectItem>
                <SelectItem value="POST">POST</SelectItem>
                <SelectItem value="PUT">PUT</SelectItem>
                <SelectItem value="PATCH">PATCH</SelectItem>
                <SelectItem value="DELETE">DELETE</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <Label className="text-xs font-extrabold">URL</Label>
            <Input
              value={data.urlTemplate}
              onChange={(e) => onChange({ urlTemplate: e.target.value })}
              placeholder="https://api.example.com/..."
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <ExpressionErrorNote value={data.urlTemplate} />

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Auth credential</Label>
          <Select
            value={data.credentialId ?? "__none__"}
            onValueChange={(val) =>
              onChange({
                credentialId: !val || val === "__none__" ? undefined : val,
              })
            }
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">None</SelectItem>
              {authCreds.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.maskedHint})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Body (for write methods)</Label>
          <Textarea
            rows={4}
            value={data.bodyTemplate}
            onChange={(e) => onChange({ bodyTemplate: e.target.value })}
            placeholder='{"value": "{{ lastOutput }}"}'
            className="font-mono text-xs"
          />
          <VariablePicker
            nodeId={node.id}
            onInsert={(expr) =>
              onChange({ bodyTemplate: `${data.bodyTemplate}${expr}` })
            }
          />
          <ExpressionErrorNote value={data.bodyTemplate} />
        </div>
      </div>
    );
  }

  // For Each node
  const parsed = forEachNodeDataSchema.safeParse(node.data);
  const data = parsed.success ? parsed.data : forEachNodeDataSchema.parse({});

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs font-extrabold">Node name</Label>
        <Input
          value={data.label}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs font-extrabold">List expression</Label>
        <Input
          value={data.listExpression}
          onChange={(e) => onChange({ listExpression: e.target.value })}
          placeholder="{{ trigger.payload.items }}"
          className="font-mono text-xs"
        />
        <ExpressionErrorNote value={data.listExpression} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs font-extrabold">Max items (cap 50)</Label>
        <Input
          type="number"
          min={1}
          max={50}
          value={data.maxItems}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n) && n >= 1) {
              onChange({ maxItems: Math.min(50, Math.round(n)) });
            }
          }}
          className="h-8 font-mono text-xs"
        />
      </div>
      <p className="text-[11px] text-muted-foreground">
        Inside the item branch, reference <code className="font-mono">{"{{ item }}"}</code>.
        Connect the end of the item branch back into this node.
      </p>
    </div>
  );
}
