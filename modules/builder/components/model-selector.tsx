"use client";

import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getDefaultModelForProvider,
  getModelsForProvider,
  modelSupportsTools,
  PROVIDER_LABELS,
} from "@/modules/builder/lib/models";
import {
  llmProviderSchema,
  type LlmProvider,
} from "@/modules/workflows/lib/schema";

export function ModelSelector({
  provider,
  modelId,
  hasTools = false,
  onChange,
}: {
  provider: LlmProvider;
  modelId: string;
  hasTools?: boolean;
  onChange: (patch: { provider?: LlmProvider; modelId?: string }) => void;
}) {
  const providerModels = getModelsForProvider(provider);
  const showToolWarning = hasTools && !modelSupportsTools(provider, modelId);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Provider</Label>
          <Select
            value={provider}
            onValueChange={(raw) => {
              const res = llmProviderSchema.safeParse(raw);
              if (!res.success) return;
              onChange({
                provider: res.data,
                modelId: getDefaultModelForProvider(res.data),
              });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PROVIDER_LABELS) as LlmProvider[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {PROVIDER_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Model</Label>
          <Select
            value={modelId}
            onValueChange={(val) => {
              if (val) onChange({ modelId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {providerModels.map((m) => (
                <SelectItem key={m.modelId} value={m.modelId}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {showToolWarning && (
        <div className="flex items-start gap-2 rounded-control border-2 border-outline bg-lemon px-3 py-2 text-xs font-medium text-ink-dark">
          <AppIcon icon={AlertCircleIcon} className="mt-0.5 size-4 shrink-0" />
          <span>
            This model does not support tool calling. Turn off tools or pick a
            tool-capable model.
          </span>
        </div>
      )}
    </div>
  );
}
