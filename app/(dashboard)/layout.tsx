import { Suspense } from "react";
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
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b-[3px] border-outline bg-panel px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Logo href="/agents" />
          <nav aria-label="Main navigation" className="flex items-center gap-4">
            <NavLink href="/agents">Agents</NavLink>
            <NavLink href="/knowledge">Knowledge</NavLink>
            <NavLink href="/credentials">Credentials</NavLink>
            <NavLink href="/agents/new">New agent</NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <ModeToggle />
          <UserButton user={session.user} />
        </div>
      </header>

      <main className="flex-1">{children}</main>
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
