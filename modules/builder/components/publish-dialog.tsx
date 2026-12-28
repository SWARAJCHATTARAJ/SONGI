"use client";

import { useState } from "react";
import { RefreshIcon, Rocket01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { useMounted } from "@/hooks/use-mounted";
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
import { toast } from "@/components/ui/toast";
import {
  useAgentVersions,
  usePublishAgent,
  useRestoreAgentVersion,
} from "@/modules/agents/hooks/use-agents";
import type { AgentDto } from "@/modules/agents/lib/serializers";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

export function PublishDialog({
  agent,
  open,
  onOpenChange,
  hasUnsavedDraft,
}: {
  agent: AgentDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasUnsavedDraft: boolean;
}) {
  const initFromCanvas = useCanvasStore((s) => s.initFromCanvas);
  const mounted = useMounted();
  const versionsQuery = useAgentVersions(agent.id);
  const publish = usePublishAgent(agent.id);
  const restore = useRestoreAgentVersion(agent.id);

  const [note, setNote] = useState("");

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await publish.mutateAsync(note);
      setNote("");
      toast.add({
        title: `Published v${res.version.version}`,
        description: "Triggers and webhooks now run this published version.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Publish failed",
        description: error instanceof Error ? error.message : "Could not publish.",
        type: "error",
      });
    }
  }

  async function handleRestore(versionId: string, versionNumber: number) {
    try {
      const updated = await restore.mutateAsync(versionId);
      initFromCanvas(agent.id, updated.canvas);
      toast.add({
        title: `Restored v${versionNumber} to draft`,
        description: "Review and publish when ready.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Restore failed",
        description: error instanceof Error ? error.message : "Could not restore.",
        type: "error",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Publish & versions</span>
            {agent.publishedAt ? (
              <Badge variant="mint" className="text-[10px]">
                Published
              </Badge>
            ) : (
              <Badge variant="lemon" className="text-[10px]">
                Draft only
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => void handlePublish(e)}
          className="flex flex-col gap-3 rounded-control border-2 border-outline bg-background p-3"
        >
          {hasUnsavedDraft && (
            <p className="text-[11px] font-bold text-tangerine">
              Save your canvas changes before publishing so the latest draft goes live.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="publish-note" className="text-xs font-extrabold">
              Change note (optional)
            </Label>
            <Input
              id="publish-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What changed in this release?"
            />
          </div>
          <Button type="submit" size="sm" disabled={publish.isPending}>
            {publish.isPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <AppIcon icon={Rocket01Icon} className="size-3.5" />
            )}
            Publish current saved draft
          </Button>
        </form>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-extrabold">Version history</p>
          {versionsQuery.isLoading ? (
            <div className="flex justify-center py-6">
              <Spinner className="size-5" />
            </div>
          ) : (versionsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-xs text-muted-foreground">
              No published versions yet.
            </p>
          ) : (
            <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
              {versionsQuery.data?.map((ver) => (
                <div
                  key={ver.id}
                  className="flex items-center justify-between gap-2 rounded-control border-2 border-outline bg-panel px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        v{ver.version}
                      </Badge>
                      <span className="truncate font-bold">
                        {ver.note || "Published release"}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                      {mounted ? new Date(ver.createdAt).toLocaleString() : ""}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={restore.isPending}
                    onClick={() => void handleRestore(ver.id, ver.version)}
                  >
                    <AppIcon icon={RefreshIcon} className="size-3" />
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
