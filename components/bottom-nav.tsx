"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Add01Icon,
  BookOpen01Icon,
  Key01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/agents", label: "Agents", icon: UserGroupIcon },
  { href: "/agents/new", label: "New", icon: Add01Icon },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen01Icon },
  { href: "/credentials", label: "Keys", icon: Key01Icon },
];

/** Thumb-reach navigation for phones. */
export function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/agents"
      ? pathname.startsWith("/agents") && pathname !== "/agents/new"
      : pathname === href;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t-[3px] border-outline bg-panel pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(
            "flex h-[3.8rem] flex-col items-center justify-center gap-0.5 text-[11px] font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset",
            isActive(item.href) && "bg-lemon text-ink-dark"
          )}
        >
          <AppIcon icon={item.icon} className="size-5" />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
