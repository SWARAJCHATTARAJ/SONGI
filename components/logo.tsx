import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  href = "/agents",
  showLabel = true,
  className,
}: {
  href?: string;
  showLabel?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 font-semibold tracking-tight text-foreground",
        className
      )}
    >
      <Image
        src="/logo.svg"
        alt="Songi"
        width={24}
        height={24}
        className="size-6 shrink-0"
      />
      {showLabel && <span className="text-base">Songi</span>}
    </Link>
  );
}
