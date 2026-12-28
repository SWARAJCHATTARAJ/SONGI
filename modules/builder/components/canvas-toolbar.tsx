"use client";

import { useEffect } from "react";
import { Panel } from "@xyflow/react";
import {
  ArrowTurnBackwardIcon,
  ArrowTurnForwardIcon,
  MagicWand01Icon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

export function CanvasToolbar() {
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const tidy = useCanvasStore((s) => s.tidy);
  const canUndo = useCanvasStore((s) => s.history.past.length > 0);
  const canRedo = useCanvasStore((s) => s.history.future.length > 0);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      // Text fields keep their own undo.
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable=true]")) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  return (
    <Panel position="top-left" className="flex gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={undo}
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
      >
        <AppIcon icon={ArrowTurnBackwardIcon} className="size-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={redo}
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
      >
        <AppIcon icon={ArrowTurnForwardIcon} className="size-4" />
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={tidy}>
        <AppIcon icon={MagicWand01Icon} className="size-3.5" />
        Tidy up
      </Button>
    </Panel>
  );
}
