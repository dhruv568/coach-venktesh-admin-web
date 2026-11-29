"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/state-views";

export default function AdminRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin route error:", error.message);
  }, [error]);

  return (
    <div className="py-10">
      <ErrorState
        title="Something went wrong in this panel"
        message={error.message || "An unexpected error occurred while rendering this module."}
        onRetry={reset}
      />
    </div>
  );
}
