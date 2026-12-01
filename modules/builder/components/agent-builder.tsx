"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Add01Icon,
  AlertCircleIcon,
  ArrowLeft01Icon,
  BotIcon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  FloppyDiskIcon,
  Message01Icon,
  PlayIcon,
  Settings01Icon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  useSaveAgentCanvas,
  useUpdateAgentMetadata,
} from "@/modules/agents/hooks/use-agents";
import type { AgentDto } from "@/modules/agents/lib/serializers";
import { AgentCanvas } from "@/modules/builder/components/agent-canvas";
import { NodeSettingsPanel } from "@/modules/builder/components/node-settings-panel";
import { flowToCanvasState } from "@/modules/builder/lib/serialize";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { ChatPanel } from "@/modules/playground/components/chat-panel";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";

export function AgentBuilder({ agent }: { agent: AgentDto }) {
  const initFromCanvas = useCanvasStore((s) => s.initFromCanvas);
  const storeAgentId = useCanvasStore((s) => s.agentId);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const isDirty = useCanvasStore((s) => s.isDirty);
  const addNode = useCanvasStore((s) => s.addNode);
  const markSaved = useCanvasStore((s) => s.markSaved);

  const saveCanvas = useSaveAgentCanvas(agent.id);
  const updateMetadata = useUpdateAgentMetadata(agent.id);

  const [rightTab, setRightTab] = useState<"settings" | "chat">("chat");
  const [editOpen, setEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(agent.name);
  const [descDraft, setDescDraft] = useState(agent.description);
  const [welcomeDraft, setWelcomeDraft] = useState(agent.welcomeMessage);

  useEffect(() => {
    if (storeAgentId !== agent.id) {
      initFromCanvas(agent.id, agent.canvas);
    }
  }, [agent.id, agent.canvas, initFromCanvas, storeAgentId]);

  const graphStatus = useMemo(() => {
    if (nodes.length === 0) return null;
    try {
      const state = flowToCanvasState(nodes, edges);
      return validateCanvasGraph(state);
    } catch {
      return { valid: false as const, errors: ["Invalid node configuration."] };
    }
  }, [nodes, edges]);

  async function handleSave() {
    try {
      const canvas = flowToCanvasState(nodes, edges);
      await saveCanvas.mutateAsync({ canvas });
      markSaved();
      toast.add({
        title: "Canvas saved",
        description: "Your workflow definition has been saved.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Failed to save",
        description:
          error instanceof Error ? error.message : "Could not save canvas.",
        type: "error",
      });
    }
  }

  async function handleSaveMetadata(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateMetadata.mutateAsync({
        name: nameDraft,
        description: descDraft,
        welcomeMessage: welcomeDraft,
      });
      setEditOpen(false);
      toast.add({ title: "Agent updated", type: "success" });
    } catch (error) {
      toast.add({
        title: "Update failed",
        description:
          error instanceof Error ? error.message : "Could not update agent.",
        type: "error",
      });
    }
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2">
        <div className="flex items-center gap-2">
          <Link
            href="/agents"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-border hover:bg-muted"
            aria-label="Back to agents"
          >
            <AppIcon icon={ArrowLeft01Icon} className="size-4" />
          </Link>
          <span className="text-xl">{agent.icon}</span>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-semibold">{agent.name}</h1>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => {
                  setNameDraft(agent.name);
                  setDescDraft(agent.description);
                  setWelcomeDraft(agent.welcomeMessage);
                  setEditOpen(true);
                }}
                aria-label="Rename or edit agent"
              >
                <AppIcon icon={Edit02Icon} className="size-3.5" />
              </Button>
              {isDirty && (
                <Badge variant="outline" className="text-[10px]">
                  Unsaved
                </Badge>
              )}
            </div>
            {agent.description && (
              <p className="text-[11px] text-muted-foreground">
                {agent.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {graphStatus && (
            <Badge
              variant={graphStatus.valid ? "secondary" : "destructive"}
              className="gap-1 text-[11px]"
              title={
                graphStatus.valid ? "Workflow is valid" : graphStatus.errors.join(" ")
              }
            >
              <AppIcon
                icon={
                  graphStatus.valid ? CheckmarkCircle02Icon : AlertCircleIcon
                }
                className="size-3"
              />
              {graphStatus.valid ? "Graph valid" : graphStatus.errors[0]}
            </Badge>
          )}

          <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => addNode("start")}
            >
              <AppIcon icon={PlayIcon} className="size-3" />
              + Start
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => addNode("agent")}
            >
              <AppIcon icon={BotIcon} className="size-3" />
              + Agent
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => addNode("end")}
            >
              <AppIcon icon={Add01Icon} className="size-3" />
              + End
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saveCanvas.isPending}
          >
            {saveCanvas.isPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <AppIcon icon={FloppyDiskIcon} className="size-3.5" />
            )}
            Save
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_400px]">
        <div className="min-h-80 border-b border-border lg:border-r lg:border-b-0">
          <AgentCanvas />
        </div>

        <div className="flex min-h-0 flex-col bg-card">
          <div className="border-b border-border px-3 py-2">
            <Tabs
              value={rightTab}
              onValueChange={(val) => {
                if (val === "settings" || val === "chat") {
                  setRightTab(val);
                }
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger value="chat" className="flex-1 gap-1.5 text-xs">
                  <AppIcon icon={Message01Icon} className="size-3.5" />
                  Test Chat
                </TabsTrigger>
                <TabsTrigger
                  value="settings"
                  className="flex-1 gap-1.5 text-xs"
                >
                  <AppIcon icon={Settings01Icon} className="size-3.5" />
                  Node Settings
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="min-h-0 flex-1">
            {rightTab === "chat" ? (
              <ChatPanel agent={agent} hasUnsavedChanges={isDirty} />
            ) : (
              <NodeSettingsPanel />
            )}
          </div>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Agent Details</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleSaveMetadata(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-agent-name" className="text-xs">
                Name
              </Label>
              <Input
                id="edit-agent-name"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-agent-desc" className="text-xs">
                Description
              </Label>
              <Input
                id="edit-agent-desc"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="edit-agent-welcome" className="text-xs">
                Welcome Message
              </Label>
              <Textarea
                id="edit-agent-welcome"
                rows={3}
                value={welcomeDraft}
                onChange={(e) => setWelcomeDraft(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateMetadata.isPending}>
                {updateMetadata.isPending ? <Spinner className="size-4" /> : null}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
