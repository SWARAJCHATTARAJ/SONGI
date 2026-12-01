"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Copy01Icon,
  Delete02Icon,
  Download01Icon,
  Edit02Icon,
} from "@hugeicons/core-free-icons";
import { AgentFace, getAgentTone } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  useDeleteAgent,
  useDuplicateAgent,
  useUpdateAgentMetadata,
} from "@/modules/agents/hooks/use-agents";
import { buildAgentExportPayload } from "@/modules/agents/lib/export-import";
import type { AgentDto } from "@/modules/agents/lib/serializers";
import { PROVIDER_LABELS } from "@/modules/builder/lib/models";

const CARD_TONE_CLASS = {
  lemon: "bg-lemon text-ink-dark",
  tangerine: "bg-tangerine text-ink-dark",
  mint: "bg-mint text-ink-dark",
} as const;

export function AgentCard({ agent }: { agent: AgentDto }) {
  const deleteAgent = useDeleteAgent();
  const duplicateAgent = useDuplicateAgent();
  const updateAgent = useUpdateAgentMetadata(agent.id);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description);

  const tone = getAgentTone(agent.id);
  const toolCount = agent.draftDefinition.tools.length;

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateAgent.mutateAsync({ name, description });
      setEditOpen(false);
      toast.add({ title: "Agent updated", type: "success" });
    } catch (error) {
      toast.add({
        title: "Could not save changes",
        description:
          error instanceof Error ? error.message : "Could not update agent.",
        type: "error",
      });
    }
  }

  async function handleDelete() {
    try {
      await deleteAgent.mutateAsync(agent.id);
      setDeleteOpen(false);
      toast.add({ title: "Agent removed", type: "success" });
    } catch (error) {
      toast.add({
        title: "Could not remove agent",
        description:
          error instanceof Error ? error.message : "Could not delete agent.",
        type: "error",
      });
    }
  }

  return (
    <>
      <Card
        className={cn(
          "flex flex-col justify-between border-[3px] border-outline shadow-hard transition-transform hover:-translate-x-[3px] hover:-translate-y-[3px]",
          CARD_TONE_CLASS[tone]
        )}
      >
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-ink-dark bg-cream p-1">
                <AgentFace tone={tone} size={36} />
              </div>
              <div className="min-w-0">
                <CardTitle className="truncate text-lg font-extrabold tracking-tight text-ink-dark">
                  {agent.name}
                </CardTitle>
                <CardDescription className="line-clamp-2 text-xs font-medium text-ink-dark">
                  {agent.description || "Ready to help out."}
                </CardDescription>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={duplicateAgent.isPending}
                onClick={async () => {
                  try {
                    await duplicateAgent.mutateAsync(agent.id);
                    toast.add({ title: "Agent duplicated", type: "success" });
                  } catch (err) {
                    toast.add({
                      title: "Duplicate failed",
                      description:
                        err instanceof Error ? err.message : "Could not copy.",
                      type: "error",
                    });
                  }
                }}
                aria-label="Duplicate agent"
                title="Duplicate"
                className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <AppIcon icon={Copy01Icon} className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = buildAgentExportPayload(agent);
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
                aria-label="Export agent JSON"
                title="Export JSON"
                className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <AppIcon icon={Download01Icon} className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setName(agent.name);
                  setDescription(agent.description);
                  setEditOpen(true);
                }}
                aria-label="Edit agent"
                className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <AppIcon icon={Edit02Icon} className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete agent"
                className="flex size-8 items-center justify-center rounded-control border-2 border-ink-dark bg-cream text-ink-dark transition-transform hover:bg-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <AppIcon icon={Delete02Icon} className="size-3.5" />
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="cream"
              className="-rotate-2 border-ink-dark text-ink-dark"
            >
              {PROVIDER_LABELS[agent.draftDefinition.model.provider]}
            </Badge>
            <Badge
              variant="cream"
              className="rotate-2 border-ink-dark text-ink-dark"
            >
              {agent.draftDefinition.model.modelId}
            </Badge>
            <Badge
              variant="cream"
              className="-rotate-1 border-ink-dark text-ink-dark"
            >
              {toolCount} {toolCount === 1 ? "tool" : "tools"}
            </Badge>
          </div>
        </CardContent>

        <CardFooter className="justify-between border-t-2 border-ink-dark bg-cream/90">
          <span className="font-mono text-xs font-medium text-ink-dark">
            {agent.canvas.nodes.length} nodes
          </span>
          <Link
            href={`/agents/${agent.id}/builder`}
            className="inline-flex h-8 items-center justify-center rounded-control border-2 border-ink-dark bg-panel px-3.5 text-xs font-extrabold text-foreground shadow-[3px_3px_0px_0px_var(--ink-dark)] transition-transform hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          >
            Open builder
          </Link>
        </CardFooter>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit agent</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleUpdate(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`rename-${agent.id}`} className="text-xs">
                Name
              </Label>
              <Input
                id={`rename-${agent.id}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`desc-${agent.id}`} className="text-xs">
                Description
              </Label>
              <Textarea
                id={`desc-${agent.id}`}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
              <Button type="submit" disabled={updateAgent.isPending}>
                {updateAgent.isPending ? <Spinner className="size-4" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{agent.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the agent, its workflow, and all saved chats.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleDelete()}
            >
              {deleteAgent.isPending ? <Spinner className="size-4" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
