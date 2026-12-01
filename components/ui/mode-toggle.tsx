"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { cn } from "cn"
import { useMounted } from "@/hooks/use-mounted"

function ModeToggleIcon({
  clipPathId,
  mode = "neutral",
}: {
  clipPathId: string
  mode?: "neutral" | "light" | "dark"
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="none"
      className={cn(
        "size-4 transition-transform",
        mode === "light" && "rotate-180"
      )}
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6.25"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      {mode !== "neutral" && (
        <>
          <line
            x1="8"
            y1="1.75"
            x2="8"
            y2="14.25"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <defs>
            <clipPath id={clipPathId}>
              <path d="M8 1.75 A6.25 6.25 0 0 1 8 14.25 Z" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipPathId})`}>
            <line
              x1="4.5"
              y1="16"
              x2="16"
              y2="4.5"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <line
              x1="6.5"
              y1="16"
              x2="18"
              y2="4.5"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <line
              x1="8.5"
              y1="16"
              x2="20"
              y2="4.5"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <line
              x1="10.5"
              y1="16"
              x2="22"
              y2="4.5"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <line
              x1="12.5"
              y1="16"
              x2="24"
              y2="4.5"
              stroke="currentColor"
              strokeWidth="1.25"
            />
          </g>
        </>
      )}
    </svg>
  )
}

function ModeToggle({
  className,
  ...props
}: React.ComponentProps<"button">) {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useMounted()
  const clipPathId = React.useId()
  const iconMode = !mounted
    ? "neutral"
    : resolvedTheme === "light"
      ? "light"
      : "dark"
  const title = !mounted
    ? "Toggle theme"
    : resolvedTheme === "dark"
      ? "Switch to light theme"
      : "Switch to dark theme"

  return (
    <button
      type="button"
      data-slot="mode-toggle"
      disabled={!mounted}
      aria-label="Toggle theme"
      title={title}
      className={cn(
        "flex size-9 items-center justify-center rounded-control border-2 border-outline bg-card text-foreground shadow-hard-sm transition-transform hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      onClick={() =>
        setTheme(resolvedTheme === "dark" ? "light" : "dark")
      }
      {...props}
    >
      <ModeToggleIcon clipPathId={clipPathId} mode={iconMode} />
    </button>
  )
}

export { ModeToggle, ModeToggleIcon }