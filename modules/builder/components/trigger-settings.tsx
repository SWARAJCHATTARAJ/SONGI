"use client";

import { useState } from "react";
import { Copy01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { useMounted } from "@/hooks/use-mounted";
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
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  useAgentWebhook,
  useRegenerateWebhookSecret,
} from "@/modules/agents/hooks/use-agents";
import type { TriggerNodeData } from "@/modules/workflows/lib/schema";

const CRON_PRESETS = [
  { label: "Hourly", cron: "0 * * * *" },
  { label: "Daily 9am", cron: "0 9 * * *" },
  { label: "Weekly", cron: "0 9 * * 1" },
] as const;

export function TriggerSettings({
  agentId,
  data,
  onChange,
}: {
  agentId: string;
  data: TriggerNodeData;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const webhookQuery = useAgentWebhook(agentId);
  const regenerate = useRegenerateWebhookSecret(agentId);
  const mounted = useMounted();
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const origin = mounted ? window.location.origin : "https://your-app";
  const displaySecret =
    revealedSecret ?? webhookQuery.data?.secretPrefix ?? "<generate-secret>";
  const webhookUrl = `${origin}/api/hooks/${agentId}/${displaySecret}`;
  const curlExample = `curl -X POST "${webhookUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"event":"ping","email":"friend@example.com"}'`;

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.add({ title: `${label} copied`, type: "success" });
    } catch {
      toast.add({ title: "Could not copy to clipboard", type: "error" });
    }
  }

  async function handleRegenerate() {
    try {
      const res = await regenerate.mutateAsync();
      setRevealedSecret(res.secret);
      toast.add({
        title: "Webhook secret regenerated",
        description: "Copy the URL now — the full secret is only shown once.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Failed to regenerate",
        description: error instanceof Error ? error.message : "Error occurred.",
        type: "error",
      });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="trigger-label" className="text-xs font-extrabold">
          Node name
        </Label>
        <Input
          id="trigger-label"
          value={data.label}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label className="text-xs font-extrabold">Trigger type</Label>
        <Select
          value={data.triggerType}
          onValueChange={(val) => {
            if (val === "webhook" || val === "schedule") {
              onChange({ triggerType: val });
            }
          }}
        >
          <SelectTrigger size="sm" className="w-full text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="webhook">Webhook (HTTP POST JSON)</SelectItem>
            <SelectItem value="schedule">Schedule (Cron)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between rounded-control border-2 border-outline bg-card px-3 py-2.5">
        <div>
          <p className="text-xs font-extrabold">Trigger enabled</p>
          <p className="text-[11px] text-muted-foreground">
            Pause without deleting the node
          </p>
        </div>
        <Switch
          checked={data.enabled}
          onCheckedChange={(enabled) => onChange({ enabled })}
        />
      </div>

      {data.triggerType === "webhook" ? (
        <div className="flex flex-col gap-2.5 rounded-control border-2 border-outline bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Webhook URL</span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={regenerate.isPending}
              onClick={() => void handleRegenerate()}
            >
              {regenerate.isPending ? (
                <Spinner className="size-3" />
              ) : (
                <AppIcon icon={RefreshIcon} className="size-3" />
              )}
              {webhookQuery.data?.exists ? "Regenerate" : "Generate"}
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              readOnly
              value={webhookUrl}
              className="h-8 font-mono text-[11px]"
            />
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={() => void handleCopy(webhookUrl, "Webhook URL")}
              aria-label="Copy webhook URL"
            >
              <AppIcon icon={Copy01Icon} className="size-3.5" />
            </Button>
          </div>

          {!revealedSecret && webhookQuery.data?.exists && (
            <p className="text-[11px] text-muted-foreground">
              Secret is hashed in storage. Regenerate to view a new plaintext URL.
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">cURL example</span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => void handleCopy(curlExample, "cURL example")}
              >
                <AppIcon icon={Copy01Icon} className="size-3" />
                Copy curl
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-control border-2 border-outline bg-background p-2 font-mono text-[10px] leading-relaxed">
              {curlExample}
            </pre>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-control border-2 border-outline bg-card p-3">
          <div className="flex flex-wrap gap-1.5">
            {CRON_PRESETS.map((p) => (
              <Button
                key={p.label}
                type="button"
                size="xs"
                variant={data.cronExpression === p.cron ? "default" : "outline"}
                onClick={() => onChange({ cronExpression: p.cron })}
              >
                {p.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cron-expr" className="text-xs font-extrabold">
              Cron expression
            </Label>
            <Input
              id="cron-expr"
              value={data.cronExpression}
              onChange={(e) => onChange({ cronExpression: e.target.value })}
              placeholder="0 9 * * *"
              className="h-8 font-mono text-xs"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cron-tz" className="text-xs font-extrabold">
              Timezone
            </Label>
            <Input
              id="cron-tz"
              value={data.timezone}
              onChange={(e) => onChange({ timezone: e.target.value })}
              placeholder="Asia/Kolkata"
              className="h-8 font-mono text-xs"
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Save the workflow to sync schedule changes to the database.
          </p>
        </div>
      )}
    </div>
  );
}
