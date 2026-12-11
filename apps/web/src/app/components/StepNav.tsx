import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";

/** The Back / actions bar under every wizard step. */
export function StepNav({
  onBack,
  note,
  children,
}: {
  onBack?: (() => void) | undefined;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={
        note === undefined
          ? "mt-8 flex items-center justify-between gap-3"
          : "mt-8 flex flex-wrap items-center justify-between gap-3"
      }
    >
      {onBack ? (
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </Button>
      ) : (
        <span />
      )}
      <div className="flex gap-2">{children}</div>
      {note !== undefined && (
        <p className="basis-full text-right text-sm text-slate-600 dark:text-slate-400">{note}</p>
      )}
    </div>
  );
}
