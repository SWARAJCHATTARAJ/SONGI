"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";

export function SongiEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  label,
  selected,
}: EdgeProps) {
  const isRunActive = useCanvasStore((s) => s.isRunActive);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: selected ? "var(--lemon)" : "var(--outline)",
          strokeWidth: 4,
          strokeLinecap: "round",
          fill: "none",
        }}
      />
      {isRunActive && (
        <circle
          r={5.5}
          className="fill-lemon stroke-ink-dark motion-reduce:hidden"
          strokeWidth={2}
        >
          <animateMotion dur="1.1s" repeatCount="indefinite" path={edgePath} />
        </circle>
      )}
      {typeof label === "string" && label.length > 0 && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className="nodrag nopan pointer-events-auto absolute rounded-full border-2 border-outline bg-panel px-2 py-0.5 font-mono text-[10px] font-medium text-foreground shadow-hard-sm"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
