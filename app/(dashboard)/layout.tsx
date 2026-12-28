import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { CommandPalette } from "@/components/command-palette";
import { Logo } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Spinner } from "@/components/ui/spinner";
import { requireAuth } from "@/modules/auth/actions";
import { UserButton } from "@/modules/auth/components/user-button";

async function AuthenticatedDashboard({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAuth();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-6 border-b-[3px] border-outline bg-panel px-4 sm:px-6 h-16">
          <Logo href="/agents" />
          <nav aria-label="Main navigation" className="mr-auto hidden items-center gap-4 md:flex">
            <NavLink href="/agents">Agents</NavLink>
            <NavLink href="/knowledge">Knowledge</NavLink>
            <NavLink href="/credentials">Credentials</NavLink>
            <NavLink href="/agents/new">New agent</NavLink>
          </nav>

        <div className="ml-auto flex items-center gap-3 md:ml-0">
          <CommandPalette />
          <ModeToggle />
          <UserButton user={session.user} />
        </div>
      </header>

      <main className="flex-1 pb-16 md:pb-0">{children}</main>
      <BottomNav />
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Spinner className="size-6" />
        </div>
      }
    >
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}
