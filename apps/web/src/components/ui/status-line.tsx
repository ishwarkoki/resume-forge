import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn.ts";

/** Polite live region. Always rendered so screen readers catch updates. */
export function StatusLine({
  message,
  busy = false,
  className,
}: {
  message: string;
  busy?: boolean;
  className?: string;
}) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "flex min-h-5 items-center gap-2 text-sm text-slate-600 empty:sr-only dark:text-slate-400",
        className,
      )}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {message}
    </p>
  );
}
