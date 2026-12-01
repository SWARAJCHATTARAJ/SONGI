import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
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
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/80 px-4 backdrop-blur-sm">
        <div className="flex items-center gap-6">
          <Logo href="/agents" />
          <nav className="flex items-center gap-4 text-sm">
            <Link
              href="/agents"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Agents
            </Link>
            <Link
              href="/agents/new"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              New Agent
            </Link>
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
        <div className="flex min-h-screen items-center justify-center">
          <Spinner className="size-6" />
        </div>
      }
    >
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}
