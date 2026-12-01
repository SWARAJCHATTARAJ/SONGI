"use client";

import Link from "next/link";
import { useState } from "react";
import { Delete02Icon, Edit02Icon } from "@hugeicons/core-free-icons";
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
import {
  useDeleteAgent,
  useUpdateAgentMetadata,
} from "@/modules/agents/hooks/use-agents";
import type { AgentDto } from "@/modules/agents/lib/serializers";
import { PROVIDER_LABELS } from "@/modules/builder/lib/models";

export function AgentCard({ agent }: { agent: AgentDto }) {
  const deleteAgent = useDeleteAgent();
  const updateAgent = useUpdateAgentMetadata(agent.id);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateAgent.mutateAsync({ name, description });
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

  async function handleDelete() {
    try {
      await deleteAgent.mutateAsync(agent.id);
      setDeleteOpen(false);
      toast.add({ title: "Agent deleted", type: "success" });
    } catch (error) {
      toast.add({
        title: "Delete failed",
        description:
          error instanceof Error ? error.message : "Could not delete agent.",
        type: "error",
      });
    }
  }

  return (
    <>
      <Card className="flex flex-col justify-between transition-shadow hover:shadow-sm">
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-xl">
                {agent.icon}
              </span>
              <div className="min-w-0">
                <CardTitle className="truncate text-base">
                  {agent.name}
                </CardTitle>
                <CardDescription className="line-clamp-2 text-xs">
                  {agent.description || "No description"}
                </CardDescription>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => {
                  setName(agent.name);
                  setDescription(agent.description);
                  setEditOpen(true);
                }}
                aria-label="Edit agent"
              >
                <AppIcon icon={Edit02Icon} className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete agent"
              >
                <AppIcon
                  icon={Delete02Icon}
                  className="size-3.5 text-muted-foreground hover:text-destructive"
                />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="text-[11px]">
              {PROVIDER_LABELS[agent.draftDefinition.model.provider]}
            </Badge>
            <Badge variant="secondary" className="text-[11px]">
              {agent.draftDefinition.tools.length} tool
              {agent.draftDefinition.tools.length === 1 ? "" : "s"}
            </Badge>
            <Badge variant="secondary" className="text-[11px]">
              {agent.canvas.nodes.length} nodes
            </Badge>
          </div>
        </CardContent>

        <CardFooter className="justify-end">
          <Link
            href={`/agents/${agent.id}/builder`}
            className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/85"
          >
            Open Builder
          </Link>
        </CardFooter>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Agent</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleUpdate(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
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
            <div className="flex flex-col gap-1">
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
              This permanently removes the agent, its canvas, and all saved
              conversations.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
