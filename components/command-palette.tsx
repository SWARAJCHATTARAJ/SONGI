"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Add01Icon,
  BookOpen01Icon,
  Key01Icon,
  Moon02Icon,
  Search01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { AgentFace, getAgentTone } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useAgents } from "@/modules/agents/hooks/use-agents";

const PAGES = [
  { href: "/agents", label: "Agents", icon: UserGroupIcon },
  { href: "/agents/new", label: "New agent", icon: Add01Icon },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen01Icon },
  { href: "/credentials", label: "Credentials", icon: Key01Icon },
];

function PaletteBody({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: agents = [] } = useAgents();

  const go = (href: string) => {
    onDone();
    router.push(href);
  };

  return (
    <Command>
      <CommandInput placeholder="Search agents and actions..." />
      <CommandList>
        <CommandEmpty>Nothing found.</CommandEmpty>
        {agents.length > 0 && (
          <CommandGroup heading="Your agents">
            {agents.map((agent) => (
              <CommandItem
                key={agent.id}
                value={`${agent.name} ${agent.id}`}
                onSelect={() => go(`/agents/${agent.id}/builder`)}
              >
                <AgentFace tone={getAgentTone(agent.id)} size={18} />
                <span className="truncate">{agent.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Go to">
          {PAGES.map((page) => (
            <CommandItem key={page.href} onSelect={() => go(page.href)}>
              <AppIcon icon={page.icon} className="size-4" />
              {page.label}
            </CommandItem>
          ))}
          <CommandItem
            onSelect={() => {
              setTheme(resolvedTheme === "dark" ? "light" : "dark");
              onDone();
            }}
          >
            <AppIcon icon={Moon02Icon} className="size-4" />
            Switch theme
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label="Search (Ctrl+K)"
      >
        <AppIcon icon={Search01Icon} className="size-4" />
        <kbd className="hidden font-mono text-[11px] lg:inline">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        {open && <PaletteBody onDone={() => setOpen(false)} />}
      </CommandDialog>
    </>
  );
}
