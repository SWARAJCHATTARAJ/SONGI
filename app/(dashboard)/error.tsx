"use client";

import { useEffect } from "react";
import { StatusScreen } from "@/components/status-screen";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error boundary", error.digest ?? "no-digest");
  }, [error.digest]);

  return (
    <StatusScreen
      faceState="error"
      tone="tangerine"
      title="Could not load workspace"
      description="Something went wrong while loading this page. Try refreshing."
      onRetry={reset}
    />
  );
}
