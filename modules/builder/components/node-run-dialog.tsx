"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>{entry?.nodeName ?? "Node run"}</span>
            {entry && (
              <Badge
                variant={entry.status === "failed" ? "destructive" : "mint"}
                className="font-mono text-[10px]"
              >
                {entry.status}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {entry && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-muted-foreground">
              <span>node: {entry.nodeId}</span>
              <span>· {entry.durationMs}ms</span>
              <span>· {entry.tokens} tokens</span>
            </div>

            {entry.error && (
              <div className="rounded-control border-2 border-outline bg-destructive/20 p-2.5 font-mono text-[11px]">
                <p className="mb-1 font-bold">Error</p>
                <p className="whitespace-pre-wrap break-words">{entry.error}</p>
              </div>
            )}

            <div>
              <p className="mb-1 font-extrabold">Input</p>
              <pre className="max-h-36 overflow-auto rounded-control border-2 border-outline bg-background p-2.5 font-mono text-[11px] whitespace-pre-wrap break-words">
                {entry.input || "(empty)"}
              </pre>
            </div>

            <div>
              <p className="mb-1 font-extrabold">Output</p>
              <pre className="max-h-48 overflow-auto rounded-control border-2 border-outline bg-background p-2.5 font-mono text-[11px] whitespace-pre-wrap break-words">
                {entry.output || "(empty)"}
              </pre>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setInspectedNodeId(null)}
          >
            Close
          </Button>
          <Link href={`/agents/${agentId}/runs`}>
            <Button type="button" onClick={() => setInspectedNodeId(null)}>
              View all runs
            </Button>
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
