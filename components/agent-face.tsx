"use client";

import { cn } from "@/lib/utils";

export type AgentFaceState = "idle" | "thinking" | "done" | "error" | "sleepy";
export type AgentFaceTone = "lemon" | "tangerine" | "mint" | "cream";

const TONE_FILL_CLASS: Record<AgentFaceTone, string> = {
  lemon: "fill-lemon",
  tangerine: "fill-tangerine",
  mint: "fill-mint",
  cream: "fill-cream",
};

export function getAgentTone(seed: string): "lemon" | "tangerine" | "mint" {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const tones = ["lemon", "tangerine", "mint"] as const;
  return tones[hash % tones.length];
}

export function AgentFace({
  state = "idle",
  tone = "lemon",
  size = 36,
  pupilOffset,
  className,
  label,
}: {
  state?: AgentFaceState;
  tone?: AgentFaceTone;
  size?: number;
  pupilOffset?: { x: number; y: number };
  className?: string;
  label?: string;
}) {
  const dx =
    state === "thinking"
      ? 0
      : Math.max(-2.5, Math.min(2.5, pupilOffset?.x ?? 0));
  const dy =
    state === "thinking"
      ? -2.2
      : Math.max(-2.5, Math.min(2.5, pupilOffset?.y ?? 0));

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "shrink-0 select-none",
        state === "thinking" && "animate-face-bounce",
        className
      )}
    >
      <circle
        cx="32"
        cy="32"
        r="29"
        strokeWidth="3.5"
        className={cn(TONE_FILL_CLASS[tone], "stroke-ink-dark")}
      />

      {state === "done" ? (
        <>
          <path
            d="M17.5 27.5C19.5 23 25 23 27 27.5"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-ink-dark"
          />
          <path
            d="M37 27.5C39 23 44.5 23 46.5 27.5"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-ink-dark"
          />
        </>
      ) : state === "sleepy" ? (
        <>
          <path
            d="M17.5 26C19.5 30 25 30 27 26"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-ink-dark"
          />
          <path
            d="M37 26C39 30 44.5 30 46.5 26"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-ink-dark"
          />
        </>
      ) : (
        <>
          <circle
            cx={22.5 + dx}
            cy={26 + dy}
            r="4.5"
            className="fill-ink-dark"
          />
          <circle
            cx={41.5 + dx}
            cy={26 + dy}
            r="4.5"
            className="fill-ink-dark"
          />
          <circle
            cx={21 + dx}
            cy={24.2 + dy}
            r="1.6"
            className="fill-cream"
          />
          <circle
            cx={40 + dx}
            cy={24.2 + dy}
            r="1.6"
            className="fill-cream"
          />
        </>
      )}

      {state === "error" ? (
        <line
          x1="22"
          y1="41"
          x2="42"
          y2="41"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="stroke-ink-dark"
        />
      ) : state === "done" ? (
        <path
          d="M19.5 36C22.5 45 41.5 45 44.5 36"
          strokeWidth="3.8"
          strokeLinecap="round"
          className="stroke-ink-dark"
        />
      ) : state === "sleepy" ? (
        <path
          d="M27 40C29.5 42.2 34.5 42.2 37 40"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="stroke-ink-dark"
        />
      ) : (
        <path
          d="M21 37.5C23.5 43.5 40.5 43.5 43 37.5"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="stroke-ink-dark"
        />
      )}
    </svg>
  );
}
