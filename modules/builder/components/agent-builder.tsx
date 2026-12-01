"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity01Icon,
  Add01Icon,
  AlertCircleIcon,
  ArrowLeft01Icon,
  BookOpen01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Download01Icon,
  Edit02Icon,
  FlashIcon,
  FloppyDiskIcon,
  GitBranchIcon,
  GitMergeIcon,
  Globe02Icon,
  Mail01Icon,
  Message01Icon,
  PlayIcon,
  RepeatIcon,
  Rocket01Icon,
  Settings01Icon,
  Table01Icon,
  UserGroupIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { AgentFace, getAgentTone } from "@/components/agent-face";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  useLatestNodeStatuses,
  useSaveAgentCanvas,
  useUpdateAgentMetadata,
} from "@/modules/agents/hooks/use-agents";
import { buildAgentExportPayload } from "@/modules/agents/lib/export-import";
import type { AgentDto } from "@/modules/agents/lib/serializers";
import { AgentCanvas } from "@/modules/builder/components/agent-canvas";
import { NodeRunDialog } from "@/modules/builder/components/node-run-dialog";
import { NodeSettingsPanel } from "@/modules/builder/components/node-settings-panel";
import { PublishDialog } from "@/modules/builder/components/publish-dialog";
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
  const runFaceState = useCanvasStore((s) => s.runFaceState);
  const addNode = useCanvasStore((s) => s.addNode);
  const markSaved = useCanvasStore((s) => s.markSaved);
  const setLatestNodeStatuses = useCanvasStore((s) => s.setLatestNodeStatuses);

  const saveCanvas = useSaveAgentCanvas(agent.id);
  const updateMetadata = useUpdateAgentMetadata(agent.id);
  const nodeStatusesQuery = useLatestNodeStatuses(agent.id);

  useEffect(() => {
    if (nodeStatusesQuery.data) {
      setLatestNodeStatuses(nodeStatusesQuery.data);
    }
  }, [nodeStatusesQuery.data, setLatestNodeStatuses]);

  const [rightTab, setRightTab] = useState<"settings" | "chat">("chat");
  const [editOpen, setEditOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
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
        title: "Saved",
        description: "Your workflow is up to date.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Could not save",
        description:
          error instanceof Error ? error.message : "Could not save workflow.",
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
      toast.add({ title: "Details saved", type: "success" });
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
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-outline bg-panel px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/agents"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-control border-2 border-outline bg-card shadow-hard-sm transition-transform hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
            aria-label="Back to agents"
          >
            <AppIcon icon={ArrowLeft01Icon} className="size-4" />
          </Link>

          <AgentFace
            tone={getAgentTone(agent.id)}
            state={runFaceState}
            size={36}
          />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-heading text-base font-extrabold tracking-tight">
                {agent.name}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setNameDraft(agent.name);
                  setDescDraft(agent.description);
                  setWelcomeDraft(agent.welcomeMessage);
                  setEditOpen(true);
                }}
                aria-label="Rename or edit agent"
                className="inline-flex size-6 items-center justify-center rounded-control border-2 border-outline bg-card text-foreground transition-colors hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <AppIcon icon={Edit02Icon} className="size-3" />
              </button>
              {isDirty ? (
                <Badge variant="lemon" className="-rotate-2">
                  Unsaved
                </Badge>
              ) : (
                <Badge variant="mint" className="-rotate-2">
                  Saved
                </Badge>
              )}
              {agent.publishedAt ? (
                <Badge variant="outline" className="font-mono text-[10px]">
                  Live
                </Badge>
              ) : (
                <Badge variant="outline" className="font-mono text-[10px]">
                  Unpublished
                </Badge>
              )}
            </div>
            {agent.description && (
              <p className="truncate text-xs text-muted-foreground">
                {agent.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {graphStatus && !graphStatus.valid && (
            <Badge
              variant="destructive"
              className="max-w-xs truncate rotate-1 gap-1"
              title={graphStatus.errors.join(" ")}
            >
              <AppIcon icon={AlertCircleIcon} className="size-3 shrink-0" />
              <span className="truncate">{graphStatus.errors[0]}</span>
            </Badge>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button type="button" variant="outline" size="sm" />}
            >
              <AppIcon icon={Add01Icon} className="size-3.5" />
              Add node
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onClick={() => addNode("agent")}
                className="cursor-pointer font-medium"
              >
                <AgentFace tone="tangerine" size={16} />
                Agent
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("router")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={GitBranchIcon} className="size-4" />
                Router
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("supervisor")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={UserGroupIcon} className="size-4" />
                Supervisor
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("merge")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={GitMergeIcon} className="size-4" />
                Merge
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("loop")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={RepeatIcon} className="size-4" />
                Loop
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("tool")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={Wrench01Icon} className="size-4" />
                Tool
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("approval")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={CheckmarkBadge01Icon} className="size-4" />
                Approval
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("knowledge")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={BookOpen01Icon} className="size-4" />
                Knowledge (RAG)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("for_each")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={RepeatIcon} className="size-4" />
                For Each
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => addNode("slack")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={Message01Icon} className="size-4" />
                Slack
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("email")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={Mail01Icon} className="size-4" />
                Email
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("sheets")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={Table01Icon} className="size-4" />
                Google Sheets
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("http_request")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={Globe02Icon} className="size-4" />
                HTTP Request
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => addNode("trigger")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={FlashIcon} className="size-4" />
                Trigger
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("start")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={PlayIcon} className="size-4" />
                Start
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => addNode("end")}
                className="cursor-pointer font-medium"
              >
                <AppIcon icon={CheckmarkCircle02Icon} className="size-4" />
                End
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href={`/agents/${agent.id}/runs`}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border-2 border-outline bg-card px-2.5 text-xs font-extrabold shadow-hard-sm transition-transform hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          >
            <AppIcon icon={Activity01Icon} className="size-3.5" />
            Runs
          </Link>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const payload = buildAgentExportPayload({
                ...agent,
                canvas: flowToCanvasState(nodes, edges),
              });
              const blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: "application/json",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "agent"}.songi.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            <AppIcon icon={Download01Icon} className="size-3.5" />
            Export
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPublishOpen(true)}
          >
            <AppIcon icon={Rocket01Icon} className="size-3.5" />
            Publish
          </Button>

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

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_410px]">
        <div className="min-h-80 border-b-[3px] border-outline lg:border-r-[3px] lg:border-b-0">
          <AgentCanvas />
        </div>

        <div className="flex min-h-0 flex-col bg-panel">
          <div className="border-b-[3px] border-outline px-3 py-2.5">
            <Tabs
              value={rightTab}
              onValueChange={(val) => {
                if (val === "settings" || val === "chat") {
                  setRightTab(val);
                }
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger
                  value="chat"
                  className="flex-1 gap-1.5 text-xs font-extrabold"
                >
                  <AppIcon icon={Message01Icon} className="size-3.5" />
                  Chat
                </TabsTrigger>
                <TabsTrigger
                  value="settings"
                  className="flex-1 gap-1.5 text-xs font-extrabold"
                >
                  <AppIcon icon={Settings01Icon} className="size-3.5" />
                  Settings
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

      <NodeRunDialog agentId={agent.id} />

      <PublishDialog
        agent={agent}
        open={publishOpen}
        onOpenChange={setPublishOpen}
        hasUnsavedDraft={isDirty}
      />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit agent details</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleSaveMetadata(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-agent-name" className="text-xs font-extrabold">
                Name
              </Label>
              <Input
                id="edit-agent-name"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-agent-desc" className="text-xs font-extrabold">
                Description
              </Label>
              <Input
                id="edit-agent-desc"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="edit-agent-welcome"
                className="text-xs font-extrabold"
              >
                Welcome message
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
