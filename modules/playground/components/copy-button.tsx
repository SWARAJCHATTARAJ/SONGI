"use client";

import { useState } from "react";
import { CheckmarkCircle02Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 self-start rounded-control px-1.5 py-1 text-[11px] font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <AppIcon
        icon={copied ? CheckmarkCircle02Icon : Copy01Icon}
        className="size-3.5"
      />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
