"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function NavLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isActive =
    href === "/agents"
      ? pathname === "/agents" || (pathname.startsWith("/agents/") && pathname !== "/agents/new")
      : pathname === href;

  return (
    <Link
      href={href}
      className={cn(
        "rounded-control px-1.5 py-1 text-sm font-medium text-foreground underline-offset-8 transition-colors outline-none hover:underline hover:decoration-lemon hover:decoration-[3px] focus-visible:ring-[3px] focus-visible:ring-ring",
        isActive && "underline decoration-lemon decoration-[3px]"
      )}
    >
      {children}
    </Link>
  );
}
