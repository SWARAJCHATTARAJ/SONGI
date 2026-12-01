"use client";

import { cn } from "@/lib/utils";

export function NodeShell({
  selected,
  running,
  className,
  children,
}: {
  selected?: boolean;
  running?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-card border-2 border-outline shadow-hard transition-transform",
        selected && "outline-[3px] outline-lemon outline-offset-[3px]",
        running && "ring-[3px] ring-cream",
        className
      )}
    >
      {children}
    </div>
  );
}
