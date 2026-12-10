import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { StatusLine } from "@/components/ui/status-line.tsx";

/** Loading skeleton + live status while an LLM call runs, friendly error with retry afterwards. */
export function RunPanel({
  pending,
  pendingMessage,
  error,
  onRetry,
}: {
  pending: boolean;
  pendingMessage: string;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3">
      <StatusLine message={pending ? pendingMessage : ""} busy={pending} />
      {pending && (
        <div className="space-y-2" data-testid="skeleton">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      )}
      {error && !pending && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
        >
          <span className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
