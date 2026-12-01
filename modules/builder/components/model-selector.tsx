"use client";

import { useEffect, useState } from "react";
import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  PlayIcon,
  RefreshIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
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
import {
  useProviderModels,
  useTestNodeModel,
} from "@/modules/builder/hooks/use-models";
import {
  getFallbackModelsForProvider,
  isLegacyUnavailableModelId,
  modelToolTestKey,
  PROVIDER_LABELS,
} from "@/modules/builder/lib/models";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import type { ModelTestResultDto } from "@/modules/runtime/actions/models";
import {
  llmProviderSchema,
  type LlmProvider,
} from "@/modules/workflows/lib/schema";

export function ModelSelector({
  provider,
  modelId,
  credentialId,
  hasTools = false,
  onChange,
}: {
  provider: LlmProvider;
  modelId: string;
  credentialId?: string;
  hasTools?: boolean;
  onChange: (patch: { provider?: LlmProvider; modelId?: string }) => void;
}) {
  const modelsQuery = useProviderModels(provider, credentialId);
  const testModel = useTestNodeModel();
  const toolTestResults = useCanvasStore((s) => s.toolTestResults);
  const hydrateToolTestResults = useCanvasStore(
    (s) => s.hydrateToolTestResults
  );
  const setToolTestResult = useCanvasStore((s) => s.setToolTestResult);

  const [chatTestResult, setChatTestResult] =
    useState<ModelTestResultDto | null>(null);
  const [toolTestUiResult, setToolTestUiResult] =
    useState<ModelTestResultDto | null>(null);
  const [testingMode, setTestingMode] = useState<"chat" | "tools" | null>(null);

  useEffect(() => {
    hydrateToolTestResults();
  }, [hydrateToolTestResults]);

  const fallbackModels = getFallbackModelsForProvider(provider);
  const listedModels = modelsQuery.data?.models ?? fallbackModels;
  const isFallbackSource = (modelsQuery.data?.source ?? "fallback") === "fallback";
  const defaultTarget =
    modelsQuery.data?.defaultModelId ?? listedModels[0]?.id ?? "provider default";

  const isInListedModels = listedModels.some((m) => m.id === modelId);
  const isUnavailableSavedModel =
    modelId !== "default" &&
    ((modelsQuery.data?.source === "api" && !isInListedModels) ||
      isLegacyUnavailableModelId(modelId));

  const testStatus =
    toolTestResults[modelToolTestKey(provider, modelId)] ?? undefined;
  const showToolWarning = hasTools && testStatus !== "passed";

  const selectValueLabel =
    modelId === "default"
      ? `Default (${defaultTarget})`
      : isInListedModels
        ? (listedModels.find((m) => m.id === modelId)?.label ?? modelId)
        : `Custom: ${modelId}`;

  async function handleRunTest(mode: "chat" | "tools") {
    setTestingMode(mode);
    try {
      const res = await testModel.mutateAsync({
        provider,
        modelId,
        credentialId,
        mode,
      });
      if (mode === "chat") {
        setChatTestResult(res);
      } else {
        setToolTestUiResult(res);
        setToolTestResult(provider, modelId, res.ok ? "passed" : "failed");
        if (res.modelId && res.modelId !== modelId) {
          setToolTestResult(provider, res.modelId, res.ok ? "passed" : "failed");
        }
      }
    } catch (error) {
      const errDto: ModelTestResultDto = {
        ok: false,
        modelId,
        latencyMs: 0,
        message: error instanceof Error ? error.message : "Model test failed.",
      };
      if (mode === "chat") {
        setChatTestResult(errDto);
      } else {
        setToolTestUiResult(errDto);
        setToolTestResult(provider, modelId, "failed");
      }
    } finally {
      setTestingMode(null);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">Provider</Label>
          <Select
            value={provider}
            onValueChange={(raw) => {
              const res = llmProviderSchema.safeParse(raw);
              if (!res.success) return;
              setChatTestResult(null);
              setToolTestUiResult(null);
              onChange({
                provider: res.data,
                modelId: "default",
              });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue>{PROVIDER_LABELS[provider]}</SelectValue>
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
          <div className="flex items-center justify-between gap-1">
            <Label className="text-xs font-extrabold">Model</Label>
            <button
              type="button"
              onClick={() => void modelsQuery.refetch()}
              disabled={modelsQuery.isFetching}
              title="Refresh models from provider"
              className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              <AppIcon
                icon={RefreshIcon}
                className={
                  modelsQuery.isFetching ? "size-3 animate-spin" : "size-3"
                }
              />
              {isFallbackSource ? "fallback" : "live"}
            </button>
          </div>
          <Select
            value={modelId}
            onValueChange={(val) => {
              if (!val) return;
              setChatTestResult(null);
              setToolTestUiResult(null);
              onChange({ modelId: val });
            }}
          >
            <SelectTrigger size="sm" className="w-full font-mono text-xs">
              <SelectValue>{selectValueLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">
                Default ({defaultTarget})
              </SelectItem>
              {listedModels.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.verified ? m.id : `${m.id} (not verified)`}
                </SelectItem>
              ))}
              {modelId !== "default" && !isInListedModels && (
                <SelectItem value={modelId}>Custom: {modelId}</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="custom-model-id" className="text-[11px] font-extrabold">
          Custom model ID (or &quot;default&quot;)
        </Label>
        <Input
          id="custom-model-id"
          value={modelId}
          onChange={(e) => {
            setChatTestResult(null);
            setToolTestUiResult(null);
            onChange({ modelId: e.target.value || "default" });
          }}
          placeholder="default"
          className="h-8 font-mono text-xs"
        />
      </div>

      {modelsQuery.data?.error && (
        <p className="font-mono text-[10px] text-muted-foreground">
          Showing unverified fallback list ({modelsQuery.data.error}).
        </p>
      )}

      {isUnavailableSavedModel && (
        <div className="flex items-start gap-2 rounded-control border-2 border-outline bg-lemon px-3 py-2 text-xs font-medium text-ink-dark">
          <AppIcon icon={AlertCircleIcon} className="mt-0.5 size-4 shrink-0" />
          <span>
            Model <code className="font-mono">{modelId}</code> is not available
            on your account. Runs will fall back to{" "}
            <code className="font-mono">{defaultTarget}</code>.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={testingMode !== null}
          onClick={() => void handleRunTest("chat")}
        >
          {testingMode === "chat" ? (
            <Spinner className="size-3" />
          ) : (
            <AppIcon icon={PlayIcon} className="size-3" />
          )}
          Test model
        </Button>

        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={testingMode !== null}
          onClick={() => void handleRunTest("tools")}
        >
          {testingMode === "tools" ? (
            <Spinner className="size-3" />
          ) : (
            <AppIcon icon={Wrench01Icon} className="size-3" />
          )}
          Test tool calling
        </Button>

        {testStatus === "passed" && (
          <Badge variant="mint" className="text-[10px]">
            Tools verified
          </Badge>
        )}
        {testStatus === "failed" && (
          <Badge variant="destructive" className="text-[10px]">
            Tools failed
          </Badge>
        )}
      </div>

      {chatTestResult && (
        <div
          className={
            chatTestResult.ok
              ? "flex items-start gap-2 rounded-control border-2 border-outline bg-mint/20 px-2.5 py-2 text-[11px]"
              : "flex items-start gap-2 rounded-control border-2 border-outline bg-destructive/20 px-2.5 py-2 text-[11px]"
          }
        >
          <AppIcon
            icon={chatTestResult.ok ? CheckmarkCircle02Icon : AlertCircleIcon}
            className="mt-0.5 size-3.5 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-bold">
              Test model ({chatTestResult.modelId}) · {chatTestResult.latencyMs}ms
            </p>
            <p className="break-words">{chatTestResult.message}</p>
            {chatTestResult.providerError &&
              chatTestResult.providerError !== chatTestResult.message && (
                <p className="font-mono text-[10px] break-all text-muted-foreground">
                  {chatTestResult.providerError}
                </p>
              )}
          </div>
        </div>
      )}

      {toolTestUiResult && (
        <div
          className={
            toolTestUiResult.ok
              ? "flex items-start gap-2 rounded-control border-2 border-outline bg-mint/20 px-2.5 py-2 text-[11px]"
              : "flex items-start gap-2 rounded-control border-2 border-outline bg-destructive/20 px-2.5 py-2 text-[11px]"
          }
        >
          <AppIcon
            icon={
              toolTestUiResult.ok ? CheckmarkCircle02Icon : AlertCircleIcon
            }
            className="mt-0.5 size-3.5 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-bold">
              Tool calling ({toolTestUiResult.modelId}) ·{" "}
              {toolTestUiResult.latencyMs}ms
            </p>
            <p className="break-words">{toolTestUiResult.message}</p>
            {toolTestUiResult.providerError &&
              toolTestUiResult.providerError !== toolTestUiResult.message && (
                <p className="font-mono text-[10px] break-all text-muted-foreground">
                  {toolTestUiResult.providerError}
                </p>
              )}
          </div>
        </div>
      )}

      {showToolWarning && (
        <div className="flex items-start gap-2 rounded-control border-2 border-outline bg-lemon px-3 py-2 text-xs font-medium text-ink-dark">
          <AppIcon icon={AlertCircleIcon} className="mt-0.5 size-4 shrink-0" />
          <span>
            {testStatus === "failed"
              ? "This model failed the tool-calling test. Pick another model or remove tools."
              : "This node has tools attached, but this model has not passed the tool-calling test yet."}
          </span>
        </div>
      )}
    </div>
  );
}
