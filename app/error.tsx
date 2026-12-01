"use client";

import { useEffect } from "react";
import { StatusScreen } from "@/components/status-screen";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only non-sensitive error identifier
    console.error("App error boundary triggered", error.digest ?? "no-digest");
  }, [error.digest]);

  return (
    <StatusScreen
      faceState="error"
      tone="tangerine"
      code="500"
      title="Something tripped up"
      description="An unexpected error got in the way. Try again or head back to your agents."
      onRetry={reset}
    />
  );
}
