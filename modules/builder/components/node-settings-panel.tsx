"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CustomToolSettings } from "@/modules/builder/components/custom-tool-settings";
import { GithubSettings } from "@/modules/builder/components/github-settings";
import { ToolPicker } from "@/modules/builder/components/tool-picker";
import {
  getDefaultModelForProvider,
  getModelsForProvider,
  PROVIDER_LABELS,
} from "@/modules/builder/lib/models";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import {
  agentNodeDataSchema,
  llmProviderSchema,
  type AgentNodeData,
  type LlmProvider,
} from "@/modules/workflows/lib/schema";

export function NodeSettingsPanel() {
  const nodes = useCanvasStore((s) => s.nodes);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  if (!selectedNode) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">
        Select a node on the canvas to inspect or edit it.
      </div>
    );
  }

  if (selectedNode.type !== "agent") {
    const label =
      typeof selectedNode.data.label === "string"
        ? selectedNode.data.label
        : selectedNode.type === "start"
          ? "Start"
          : "End";

    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold capitalize">
            {selectedNode.type} node
          </h3>
          <Button
            type="button"
            variant="destructive"
            size="icon-sm"
            onClick={() => deleteNode(selectedNode.id)}
            aria-label="Delete node"
          >
            <AppIcon icon={Delete02Icon} className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="node-label" className="text-xs font-extrabold">
            Label
          </Label>
          <Input
            id="node-label"
            value={label}
            onChange={(e) =>
              updateNodeData(selectedNode.id, { label: e.target.value })
            }
          />
        </div>
      </div>
    );
  }

  const parsed = agentNodeDataSchema.safeParse(selectedNode.data);
  const data: AgentNodeData = parsed.success
    ? parsed.data
    : agentNodeDataSchema.parse({});

  const providerModels = getModelsForProvider(data.provider);
  const hasGithubTools = data.tools.some((t) => t.toolId.startsWith("github_"));
  const customToolIndex = data.tools.findIndex(
    (t) => t.toolId === "custom_http"
  );

  function update(patch: Partial<AgentNodeData>) {
    updateNodeData(selectedNode!.id, patch);
  }

  function handleProviderChange(raw: string | null) {
    const res = llmProviderSchema.safeParse(raw);
    if (!res.success) return;
    const provider: LlmProvider = res.data;
    update({
      provider,
      modelId: getDefaultModelForProvider(provider),
    });
  }

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold">Agent node</h3>
            <p className="font-mono text-[11px] text-muted-foreground">
              {selectedNode.id}
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="icon-sm"
            onClick={() => deleteNode(selectedNode.id)}
            aria-label="Delete agent node"
          >
            <AppIcon icon={Delete02Icon} className="size-4" />
          </Button>
        </div>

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

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs font-extrabold">Provider</Label>
            <Select
              value={data.provider}
              onValueChange={handleProviderChange}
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
              value={data.modelId}
              onValueChange={(val) => {
                if (val) update({ modelId: val });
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
        </div>

        <div className="flex items-center justify-between rounded-control border-2 border-outline bg-card px-3 py-2.5">
          <div>
            <p className="text-xs font-extrabold">Conversation memory</p>
            <p className="text-[11px] text-muted-foreground">
              Include earlier messages when running
            </p>
          </div>
          <Switch
            checked={data.memoryEnabled}
            onCheckedChange={(checked) => update({ memoryEnabled: checked })}
          />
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
