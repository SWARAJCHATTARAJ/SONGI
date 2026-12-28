import Link from "next/link";
import { AgentFace } from "@/components/agent-face";
import { cn } from "@/lib/utils";

export function Logo({
  href = "/agents",
  showLabel = true,
  size = 30,
  className,
}: {
  href?: string;
  showLabel?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-control font-heading font-extrabold tracking-tight text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className
      )}
    >
      <AgentFace tone="lemon" size={size} label="songi" />
      {showLabel && (
        <span className="text-xl leading-none font-extrabold tracking-tight lowercase">
          songi
        </span>
      )}
    </Link>
  );
}
