import { TriangleAlert } from "lucide-react";
import { Component, Suspense, type ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { StatusLine } from "@/components/ui/status-line.tsx";

class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
      >
        <span className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Couldn't load this step. Check your connection and reload.
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload
        </Button>
      </div>
    );
  }
}

/** Suspense plus an error boundary for a lazily loaded chunk. */
export function LazyBoundary({ children }: { children: ReactNode }) {
  return (
    <ChunkErrorBoundary>
      <Suspense fallback={<StatusLine message="Loading..." busy className="min-h-40" />}>
        {children}
      </Suspense>
    </ChunkErrorBoundary>
  );
}
