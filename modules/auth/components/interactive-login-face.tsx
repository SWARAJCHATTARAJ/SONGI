"use client";

import { useEffect, useRef, useState } from "react";
import { AgentFace } from "@/components/agent-face";

export function InteractiveLoginFace() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;

    function handlePointerMove(e: PointerEvent) {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const maxOffset = 2.4;
      const scale = Math.min(1, dist / 220);
      setPupilOffset({
        x: (dx / dist) * maxOffset * scale,
        y: (dy / dist) * maxOffset * scale,
      });
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  return (
    <div
      ref={containerRef}
      className="inline-flex items-center justify-center rounded-full border-[3px] border-outline bg-panel p-3 shadow-hard"
    >
      <AgentFace
        tone="lemon"
        size={128}
        pupilOffset={pupilOffset}
        label="songi mascot face"
      />
    </div>
  );
}
