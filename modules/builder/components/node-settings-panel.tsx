"use client";

import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { AppNodeSettings } from "@/modules/builder/components/app-node-settings";
import { CustomToolSettings } from "@/modules/builder/components/custom-tool-settings";
import { GithubSettings } from "@/modules/builder/components/github-settings";
import { ModelSelector } from "@/modules/builder/components/model-selector";
import { ToolPicker } from "@/modules/builder/components/tool-picker";
import { TriggerSettings } from "@/modules/builder/components/trigger-settings";
import {
  ExpressionErrorNote,
  VariablePicker,
} from "@/modules/builder/components/variable-picker";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import { TOOLS_CATALOG } from "@/modules/builder/lib/tools-catalog";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { useCredentials } from "@/modules/credentials/hooks/use-credentials";
import {
  agentNodeDataSchema,
  approvalNodeDataSchema,
  loopNodeDataSchema,
  mergeNodeDataSchema,
  routerNodeDataSchema,
  supervisorNodeDataSchema,
  toolNodeDataSchema,
  triggerNodeDataSchema,
} from "@/modules/workflows/lib/schema";

const DEFAULT_TOOL_MAPPING: Record<string, Record<string, string>> = {
  weather: { city: "{{input}}", days: "3" },
  web_search: { query: "{{input}}" },
  read_webpage: { url: "{{input}}" },
  calculator: { expression: "{{input}}" },
  aria_research: { query: "{{input}}" },
  prosno_code_search: { repo: "owner/repo", query: "{{input}}" },
  github_read_file: { path: "{{input}}" },
  github_search_code: { query: "{{input}}" },
  github_get_pr: { prNumber: "{{input}}" },
  github_get_diff: { prNumber: "{{input}}" },
  custom_http: { body: "{{input}}" },
};

function createRouteId(): string {
  return `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

function SettingsHeader({
  title,
  nodeId,
  onDelete,
}: {
  title: string;
  nodeId: string;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h3 className="text-sm font-extrabold">{title}</h3>
        <p className="font-mono text-[11px] text-muted-foreground">{nodeId}</p>
      </div>
      <Button
        type="button"
        variant="destructive"
        size="icon-sm"
        onClick={onDelete}
        aria-label={`Delete ${title}`}
      >
        <AppIcon icon={Delete02Icon} className="size-4" />
      </Button>
    </div>
  );
}

export function NodeSettingsPanel() {
  const agentId = useCanvasStore((s) => s.agentId);
  const nodes = useCanvasStore((s) => s.nodes);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const credentialsQuery = useCredentials();
  const apiKeyCredentials = (credentialsQuery.data ?? []).filter(
    (c) => c.type === "api_key"
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  if (!selectedNode) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">
        Select a node on the canvas to inspect or edit it.
      </div>
    );
  }

  const update = (patch: Record<string, unknown>) =>
    updateNodeData(selectedNode.id, patch);

  if (selectedNode.type === "start" || selectedNode.type === "end") {
    const label =
      typeof selectedNode.data.label === "string"
        ? selectedNode.data.label
        : selectedNode.type === "start"
          ? "Start"
          : "End";

    return (
      <div className="flex flex-col gap-4 p-4">
        <SettingsHeader
          title={selectedNode.type === "start" ? "Start node" : "End node"}
          nodeId={selectedNode.id}
          onDelete={() => deleteNode(selectedNode.id)}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="node-label" className="text-xs font-extrabold">
            Label
          </Label>
          <Input
            id="node-label"
            value={label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>
      </div>
    );
  }

  if (selectedNode.type === "trigger") {
    const parsed = triggerNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success ? parsed.data : triggerNodeDataSchema.parse({});

    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title="Trigger node"
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />
          {agentId && (
            <TriggerSettings agentId={agentId} data={data} onChange={update} />
          )}
        </div>
      </ScrollArea>
    );
  }

  if (
    selectedNode.type === "knowledge" ||
    selectedNode.type === "slack" ||
    selectedNode.type === "email" ||
    selectedNode.type === "sheets" ||
    selectedNode.type === "http_request" ||
    selectedNode.type === "for_each"
  ) {
    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title={`${selectedNode.type.replace("_", " ")} node`}
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />
          <AppNodeSettings node={selectedNode} onChange={update} />
        </div>
      </ScrollArea>
    );
  }

  if (selectedNode.type === "router") {
    const parsed = routerNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success ? parsed.data : routerNodeDataSchema.parse({});

    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title="Router node"
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="router-label" className="text-xs font-extrabold">
              Node name
            </Label>
            <Input
              id="router-label"
              value={data.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-extrabold">Routing mode</Label>
              <Select
                value={data.mode}
                onValueChange={(val) => {
                  if (val === "rule" || val === "llm") update({ mode: val });
                }}
              >
                <SelectTrigger size="sm" className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rule">Rule keywords</SelectItem>
                  <SelectItem value="llm">LLM structured</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="router-max-iter" className="text-xs font-extrabold">
                Max iterations
              </Label>
              <Input
                id="router-max-iter"
                type="number"
                min={1}
                max={10}
                value={data.maxIterations}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 1) {
                    update({ maxIterations: Math.min(10, Math.round(num)) });
                  }
                }}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          {data.mode === "llm" && (
            <>
              <ModelSelector
                provider={data.provider}
                modelId={data.modelId}
                onChange={update}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="router-inst" className="text-xs font-extrabold">
                  Routing prompt
                </Label>
                <Textarea
                  id="router-inst"
                  rows={3}
                  value={data.instructions}
                  onChange={(e) => update({ instructions: e.target.value })}
                  className="text-xs"
                />
              </div>
            </>
          )}

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-extrabold">Branches</Label>
              {data.routes.length < 8 && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    const nextNum = data.routes.length + 1;
                    update({
                      routes: [
                        ...data.routes,
                        {
                          id: createRouteId(),
                          label: `branch_${nextNum}`,
                          condition: "",
                        },
                      ],
                    });
                  }}
                >
                  <AppIcon icon={Add01Icon} className="size-3" />
                  Add branch
                </Button>
              )}
            </div>

            {data.routes.map((route, idx) => (
              <div
                key={route.id}
                className="flex flex-col gap-2 rounded-control border-2 border-outline bg-card p-2.5"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={route.label}
                    onChange={(e) => {
                      const next = data.routes.map((r, i) =>
                        i === idx ? { ...r, label: e.target.value } : r
                      );
                      update({ routes: next });
                    }}
                    placeholder="Branch label"
                    className="h-8 font-mono text-xs"
                  />
                  {data.routes.length > 1 && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon-xs"
                      onClick={() =>
                        update({
                          routes: data.routes.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove branch"
                    >
                      <AppIcon icon={Delete02Icon} className="size-3" />
                    </Button>
                  )}
                </div>
                <Input
                  value={route.condition}
                  onChange={(e) => {
                    const next = data.routes.map((r, i) =>
                      i === idx ? { ...r, condition: e.target.value } : r
                    );
                    update({ routes: next });
                  }}
                  placeholder={
                    data.mode === "rule"
                      ? "Keywords (comma-separated) or /regex/"
                      : "When to pick this branch"
                  }
                  className="h-8 text-xs"
                />
              </div>
            ))}
            <p className="text-[11px] text-muted-foreground">
              Connect every branch handle plus the built-in default handle.
            </p>
          </div>
        </div>
      </ScrollArea>
    );
  }

  if (selectedNode.type === "supervisor") {
    const parsed = supervisorNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success
      ? parsed.data
      : supervisorNodeDataSchema.parse({});

    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title="Supervisor node"
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-label" className="text-xs font-extrabold">
              Node name
            </Label>
            <Input
              id="sup-label"
              value={data.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>

          <ModelSelector
            provider={data.provider}
            modelId={data.modelId}
            onChange={update}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-inst" className="text-xs font-extrabold">
              Coordinator instructions
            </Label>
            <Textarea
              id="sup-inst"
              rows={4}
              value={data.instructions}
              onChange={(e) => update({ instructions: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-steps" className="text-xs font-extrabold">
              Max delegation steps (1-15)
            </Label>
            <Input
              id="sup-steps"
              type="number"
              min={1}
              max={15}
              value={data.maxSteps}
              onChange={(e) => {
                const num = Number(e.target.value);
                if (Number.isFinite(num) && num >= 1) {
                  update({ maxSteps: Math.min(15, Math.round(num)) });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>

          <p className="rounded-control border-2 border-outline bg-card p-2.5 text-[11px] text-muted-foreground">
            Connect the <strong>workers</strong> handle to one or more Agent
            nodes, and connect <strong>done</strong> to the next step or End.
          </p>
        </div>
      </ScrollArea>
    );
  }

  if (selectedNode.type === "merge") {
    const parsed = mergeNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success ? parsed.data : mergeNodeDataSchema.parse({});

    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title="Merge node"
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="merge-label" className="text-xs font-extrabold">
              Node name
            </Label>
            <Input
              id="merge-label"
              value={data.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-extrabold">Merge mode</Label>
            <Select
              value={data.mode}
              onValueChange={(val) => {
                if (val === "concat" || val === "summarize") {
                  update({ mode: val });
                }
              }}
            >
              <SelectTrigger size="sm" className="w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="concat">Concatenate outputs</SelectItem>
                <SelectItem value="summarize">LLM summarize</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {data.mode === "summarize" && (
            <>
              <ModelSelector
                provider={data.provider}
                modelId={data.modelId}
                onChange={update}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="merge-inst" className="text-xs font-extrabold">
                  Summary instructions
                </Label>
                <Textarea
                  id="merge-inst"
                  rows={4}
                  value={data.instructions}
                  onChange={(e) => update({ instructions: e.target.value })}
                  className="text-xs"
                />
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    );
  }

  if (selectedNode.type === "loop") {
    const parsed = loopNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success ? parsed.data : loopNodeDataSchema.parse({});

    return (
      <div className="flex flex-col gap-4 p-4">
        <SettingsHeader
          title="Loop node"
          nodeId={selectedNode.id}
          onDelete={() => deleteNode(selectedNode.id)}
        />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="loop-label" className="text-xs font-extrabold">
            Node name
          </Label>
          <Input
            id="loop-label"
            value={data.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="loop-max" className="text-xs font-extrabold">
            Max iterations (1-10)
          </Label>
          <Input
            id="loop-max"
            type="number"
            min={1}
            max={10}
            value={data.maxIterations}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num) && num >= 1) {
                update({ maxIterations: Math.min(10, Math.round(num)) });
              }
            }}
            className="h-8 font-mono text-xs"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="loop-exit" className="text-xs font-extrabold">
            Early exit keyword (optional)
          </Label>
          <Input
            id="loop-exit"
            value={data.exitCondition}
            onChange={(e) => update({ exitCondition: e.target.value })}
            placeholder="APPROVED"
            className="font-mono text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            Exits early if the latest output contains this text.
          </p>
        </div>
      </div>
    );
  }

  if (selectedNode.type === "tool") {
    const parsed = toolNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success ? parsed.data : toolNodeDataSchema.parse({});
    const mappingEntries = Object.entries(data.inputMapping);

    return (
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-4 p-4">
          <SettingsHeader
            title="Tool node"
            nodeId={selectedNode.id}
            onDelete={() => deleteNode(selectedNode.id)}
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tool-node-label" className="text-xs font-extrabold">
              Node name
            </Label>
            <Input
              id="tool-node-label"
              value={data.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-extrabold">Tool</Label>
            <Select
              value={data.toolId}
              onValueChange={(nextId) => {
                if (!nextId) return;
                update({
                  toolId: nextId,
                  inputMapping: DEFAULT_TOOL_MAPPING[nextId] ?? {
                    input: "{{input}}",
                  },
                  toolConfig:
                    nextId === "custom_http" ? defaultCustomToolConfig() : {},
                });
              }}
            >
              <SelectTrigger size="sm" className="w-full font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TOOLS_CATALOG.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-extrabold">Input mapping</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  update({
                    inputMapping: {
                      ...data.inputMapping,
                      [`arg${mappingEntries.length + 1}`]: "{{lastOutput}}",
                    },
                  })
                }
              >
                <AppIcon icon={Add01Icon} className="size-3" />
                Add field
              </Button>
            </div>

            {mappingEntries.map(([key, val], idx) => (
              <div key={`${key}-${idx}`} className="flex items-center gap-1.5">
                <Input
                  value={key}
                  onChange={(e) => {
                    const next: Record<string, string> = {};
                    mappingEntries.forEach(([k, v], i) => {
                      next[i === idx ? e.target.value : k] = v;
                    });
                    update({ inputMapping: next });
                  }}
                  placeholder="arg"
                  className="h-8 w-28 font-mono text-xs"
                />
                <Input
                  value={val}
                  onChange={(e) =>
                    update({
                      inputMapping: { ...data.inputMapping, [key]: e.target.value },
                    })
                  }
                  placeholder="{{input}}"
                  className="h-8 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    const next = { ...data.inputMapping };
                    delete next[key];
                    update({ inputMapping: next });
                  }}
                  aria-label="Remove field"
                >
                  <AppIcon icon={Delete02Icon} className="size-3" />
                </Button>
              </div>
            ))}
            <p className="font-mono text-[10px] text-muted-foreground">
              Use {"{{input}}"}, {"{{lastOutput}}"}, {"{{trigger.payload}}"}, or {"{{outputs.nodeId}}"}.
            </p>
            <VariablePicker
              nodeId={selectedNode.id}
              onInsert={(expr) => {
                const firstKey = mappingEntries[0]?.[0];
                if (!firstKey) return;
                update({
                  inputMapping: {
                    ...data.inputMapping,
                    [firstKey]: `${data.inputMapping[firstKey] ?? ""}${expr}`,
                  },
                });
              }}
            />
            {mappingEntries.map(([key, val]) => (
              <ExpressionErrorNote key={`err-${key}`} value={val} />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="tool-retry" className="text-[11px] font-extrabold">
                Retries
              </Label>
              <Input
                id="tool-retry"
                type="number"
                min={0}
                max={3}
                value={data.retryCount ?? 0}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 0) {
                    update({ retryCount: Math.min(3, Math.round(num)) });
                  }
                }}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="tool-backoff" className="text-[11px] font-extrabold">
                Backoff (ms)
              </Label>
              <Input
                id="tool-backoff"
                type="number"
                min={100}
                max={10000}
                step={100}
                value={data.retryBackoffMs ?? 500}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 100) {
                    update({
                      retryBackoffMs: Math.min(10000, Math.round(num)),
                    });
                  }
                }}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="tool-timeout" className="text-[11px] font-extrabold">
                Timeout (ms)
              </Label>
              <Input
                id="tool-timeout"
                type="number"
                min={1000}
                max={120000}
                step={1000}
                value={data.timeoutMs ?? 15000}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 1000) {
                    update({
                      timeoutMs: Math.min(120000, Math.round(num)),
                    });
                  }
                }}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          {data.toolId.startsWith("github_") && (
            <GithubSettings
              value={data.github}
              onChange={(github) => update({ github })}
            />
          )}

          {data.toolId === "custom_http" && (
            <CustomToolSettings
              toolRef={{ toolId: "custom_http", config: data.toolConfig }}
              onChange={(toolConfig) => update({ toolConfig })}
            />
          )}
        </div>
      </ScrollArea>
    );
  }

  if (selectedNode.type === "approval") {
    const parsed = approvalNodeDataSchema.safeParse(selectedNode.data);
    const data = parsed.success
      ? parsed.data
      : approvalNodeDataSchema.parse({});

    return (
      <div className="flex flex-col gap-4 p-4">
        <SettingsHeader
          title="Approval node"
          nodeId={selectedNode.id}
          onDelete={() => deleteNode(selectedNode.id)}
        />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="approval-label" className="text-xs font-extrabold">
            Node name
          </Label>
          <Input
            id="approval-label"
            value={data.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="approval-prompt" className="text-xs font-extrabold">
            Prompt shown to reviewer
          </Label>
          <Textarea
            id="approval-prompt"
            rows={4}
            value={data.prompt}
            onChange={(e) => update({ prompt: e.target.value })}
            className="text-xs"
          />
        </div>
      </div>
    );
  }

  // Default: Agent node
  const parsed = agentNodeDataSchema.safeParse(selectedNode.data);
  const data = parsed.success ? parsed.data : agentNodeDataSchema.parse({});
  const hasGithubTools = data.tools.some((t) => t.toolId.startsWith("github_"));
  const customToolIndex = data.tools.findIndex(
    (t) => t.toolId === "custom_http"
  );

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-4 p-4">
        <SettingsHeader
          title="Agent node"
          nodeId={selectedNode.id}
          onDelete={() => deleteNode(selectedNode.id)}
        />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-node-label" className="text-xs font-extrabold">
            Node name
          </Label>
          <Input
            id="agent-node-label"
            value={data.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>

        <ModelSelector
          provider={data.provider}
          modelId={data.modelId}
          credentialId={data.credentialId}
          hasTools={data.tools.length > 0}
          onChange={update}
        />

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-extrabold">API credential</Label>
          <Select
            value={data.credentialId ?? "__env__"}
            onValueChange={(val) => {
              update({
                credentialId: !val || val === "__env__" ? undefined : val,
              });
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue>
                {data.credentialId
                  ? (() => {
                      const matched = apiKeyCredentials.find(
                        (c) => c.id === data.credentialId
                      );
                      return matched
                        ? `${matched.name} (${matched.maskedHint})`
                        : "Saved credential";
                    })()
                  : "Server environment (default)"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__env__">Server environment (default)</SelectItem>
              {apiKeyCredentials.map((cred) => (
                <SelectItem key={cred.id} value={cred.id}>
                  {cred.name} ({cred.maskedHint})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-instructions" className="text-xs font-extrabold">
            System instructions
          </Label>
          <Textarea
            id="agent-instructions"
            rows={5}
            value={data.instructions}
            onChange={(e) => update({ instructions: e.target.value })}
            placeholder="Describe how this friend should help..."
            className="text-xs"
          />
          <VariablePicker
            nodeId={selectedNode.id}
            onInsert={(expr) =>
              update({ instructions: `${data.instructions}${expr}` })
            }
          />
          <ExpressionErrorNote value={data.instructions} />
        </div>

        <div className="flex flex-col gap-2.5 rounded-control border-2 border-outline bg-card p-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <Label className="text-xs font-extrabold">Memory mode</Label>
              <Select
                value={
                  data.memoryMode ?? (data.memoryEnabled ? "last_n" : "none")
                }
                onValueChange={(val) => {
                  if (val === "none" || val === "last_n" || val === "summary") {
                    update({
                      memoryMode: val,
                      memoryEnabled: val !== "none",
                    });
                  }
                }}
              >
                <SelectTrigger size="sm" className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (stateless)</SelectItem>
                  <SelectItem value="last_n">Last N messages</SelectItem>
                  <SelectItem value="summary">Summarize older</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="mem-window" className="text-xs font-extrabold">
                Window size
              </Label>
              <Input
                id="mem-window"
                type="number"
                min={2}
                max={50}
                value={data.memoryWindowSize ?? 10}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 2) {
                    update({ memoryWindowSize: Math.min(50, Math.round(n)) });
                  }
                }}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Controls how conversation history is trimmed or summarized before calling this agent.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="max-tool-calls" className="text-xs font-extrabold">
              Max tool calls
            </Label>
            <Input
              id="max-tool-calls"
              type="number"
              min={1}
              max={20}
              value={data.maxToolCalls}
              onChange={(e) => {
                const parsedNum = Number(e.target.value);
                if (Number.isFinite(parsedNum) && parsedNum >= 1) {
                  update({ maxToolCalls: Math.min(20, Math.round(parsedNum)) });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timeout-ms" className="text-xs font-extrabold">
              Timeout (ms)
            </Label>
            <Input
              id="timeout-ms"
              type="number"
              min={5000}
              max={120000}
              step={5000}
              value={data.timeoutMs}
              onChange={(e) => {
                const parsedNum = Number(e.target.value);
                if (Number.isFinite(parsedNum) && parsedNum >= 5000) {
                  update({
                    timeoutMs: Math.min(120000, Math.round(parsedNum)),
                  });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-retry" className="text-xs font-extrabold">
              Retries (0–3)
            </Label>
            <Input
              id="agent-retry"
              type="number"
              min={0}
              max={3}
              value={data.retryCount ?? 0}
              onChange={(e) => {
                const parsedNum = Number(e.target.value);
                if (Number.isFinite(parsedNum) && parsedNum >= 0) {
                  update({ retryCount: Math.min(3, Math.round(parsedNum)) });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-backoff" className="text-xs font-extrabold">
              Backoff (ms)
            </Label>
            <Input
              id="agent-backoff"
              type="number"
              min={100}
              max={10000}
              step={100}
              value={data.retryBackoffMs ?? 500}
              onChange={(e) => {
                const parsedNum = Number(e.target.value);
                if (Number.isFinite(parsedNum) && parsedNum >= 100) {
                  update({
                    retryBackoffMs: Math.min(10000, Math.round(parsedNum)),
                  });
                }
              }}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <Label className="text-xs font-extrabold">Tools</Label>
          <ToolPicker
            tools={data.tools}
            onChange={(nextTools) => update({ tools: nextTools })}
          />
        </div>

        {hasGithubTools && (
          <GithubSettings
            value={data.github}
            onChange={(github) => update({ github })}
          />
        )}

        {customToolIndex >= 0 && (
          <CustomToolSettings
            toolRef={data.tools[customToolIndex]}
            onChange={(nextConfig) => {
              const nextTools = data.tools.map((t, i) =>
                i === customToolIndex ? { ...t, config: nextConfig } : t
              );
              update({ tools: nextTools });
            }}
          />
        )}
      </div>
    </ScrollArea>
  );
}
