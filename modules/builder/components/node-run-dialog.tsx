"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

export function NodeRunDialog({ agentId }: { agentId: string }) {
  const inspectedNodeId = useCanvasStore((s) => s.inspectedNodeId);
  const latestNodeStatuses = useCanvasStore((s) => s.latestNodeStatuses);
  const setInspectedNodeId = useCanvasStore((s) => s.setInspectedNodeId);

  const entry = inspectedNodeId ? latestNodeStatuses[inspectedNodeId] : null;

  return (
    <Dialog
      open={Boolean(inspectedNodeId && entry)}
      onOpenChange={(open) => {
        if (!open) setInspectedNodeId(null);
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="min-w-0 shrink-0 pr-8">
          <DialogTitle className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 break-words">
              {entry?.nodeName ?? "Node run"}
            </span>
            {entry && (
              <Badge
                variant={entry.status === "failed" ? "destructive" : "mint"}
                className="shrink-0 font-mono text-[10px]"
              >
                {entry.status}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {entry && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 text-xs">
            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-muted-foreground">
              <span className="min-w-0 break-all">node: {entry.nodeId}</span>
              <span>· {entry.durationMs}ms</span>
              <span>· {entry.tokens} tokens</span>
            </div>

            {entry.error && (
              <div className="min-w-0 shrink-0 rounded-control border-2 border-outline bg-destructive/20 p-2.5 font-mono text-[11px]">
                <p className="mb-1 font-bold">Error</p>
                <div className="max-h-48 overflow-y-auto">
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {entry.error}
                  </p>
                </div>
              </div>
            )}

            <div className="min-w-0">
              <p className="mb-1 font-extrabold">Input</p>
              <pre className="max-h-36 overflow-auto rounded-control border-2 border-outline bg-background p-2.5 font-mono text-[11px] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {entry.input || "(empty)"}
              </pre>
            </div>

            <div className="min-w-0">
              <p className="mb-1 font-extrabold">Output</p>
              <pre className="max-h-48 overflow-auto rounded-control border-2 border-outline bg-background p-2.5 font-mono text-[11px] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {entry.output || "(empty)"}
              </pre>
            </div>
          </div>
        )}

        <DialogFooter className="shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setInspectedNodeId(null)}
          >
            Close
          </Button>
          <Link
            href={`/agents/${agentId}/runs`}
            className={buttonVariants()}
            onClick={() => setInspectedNodeId(null)}
          >
            View all runs
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
