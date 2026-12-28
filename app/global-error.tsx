"use client";

import "./globals.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-card border-[3px] border-outline bg-panel p-8 text-center shadow-hard-lg">
          <h1 className="text-2xl font-extrabold tracking-tight">
            Something went wrong
          </h1>
          <p className="text-sm text-muted-foreground">
            An unexpected error interrupted the page.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-9 items-center justify-center rounded-control border-2 border-outline bg-lemon px-4 text-sm font-extrabold text-ink-dark shadow-hard-sm"
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}
