"use client";

import Link from "next/link";
import { AgentFace, type AgentFaceState } from "@/components/agent-face";
import { Button, buttonVariants } from "@/components/ui/button";

export function StatusScreen({
  faceState = "error",
  tone = "tangerine",
  code,
  title,
  description,
  onRetry,
  backHref = "/agents",
  backLabel = "Back to agents",
}: {
  faceState?: AgentFaceState;
  tone?: "lemon" | "tangerine" | "mint";
  code?: string;
  title: string;
  description: string;
  onRetry?: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="dot-grid-bg flex min-h-[calc(100vh-4rem)] flex-1 items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-card border-[3px] border-outline bg-panel p-8 text-center shadow-hard-lg">
        <AgentFace state={faceState} tone={tone} size={80} label={title} />
        {code && (
          <span className="rounded-full border-2 border-outline bg-lemon px-3 py-0.5 font-mono text-xs font-bold text-ink-dark">
            {code}
          </span>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2.5">
          {onRetry && (
            <Button type="button" variant="tangerine" onClick={onRetry}>
              Try again
            </Button>
          )}
          <Link
            href={backHref}
            className={buttonVariants()}
          >
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
