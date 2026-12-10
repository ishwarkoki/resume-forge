import { scoreResume, type Job, type Resume } from "@resume-forge/core";
import { Check, ListChecks, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { KeywordDialog, type KeywordTarget } from "@/features/keywords/KeywordDialog.tsx";
import { cn } from "@/lib/cn.ts";
import { useWizard } from "@/stores/wizard.ts";

interface Walk {
  /** Keywords still to visit, in order. */
  queue: string[];
  total: number;
  done: number;
}

export function AtsPanel({ resume, job }: { resume: Resume; job: Job }) {
  const report = useMemo(() => scoreResume(resume, job), [resume, job]);
  const skipped = useWizard((s) => s.skippedKeywords);
  const [active, setActive] = useState<KeywordTarget | null>(null);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [popped, setPopped] = useState<ReadonlySet<string>>(new Set());
  const before = useRef<Map<string, boolean> | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const card = useRef<HTMLDivElement>(null);

  // Pills that just turned green get a short pop (CSS drops it under reduced motion).
  useEffect(() => {
    const prev = before.current;
    const next = new Map(report.hits.map((h) => [h.keyword, h.found]));
    before.current = next;
    if (!prev) return;
    const fresh = report.hits.filter((h) => h.found && prev.get(h.keyword) === false);
    if (fresh.length === 0) return;
    setPopped((p) => new Set([...p, ...fresh.map((h) => h.keyword)]));
    const t = window.setTimeout(() => {
      setPopped((p) => new Set([...p].filter((k) => !fresh.some((h) => h.keyword === k))));
    }, 1400);
    return () => {
      window.clearTimeout(t);
    };
  }, [report]);

  if (report.hits.length === 0) return null;

  const isSkipped = (k: string): boolean =>
    skipped.some((s) => s.toLowerCase() === k.toLowerCase());
  const tierOf = (k: string): "must" | "nice" =>
    report.hits.find((h) => h.keyword === k)?.tier ?? "nice";
  const open = (keyword: string, from: HTMLElement): void => {
    opener.current = from;
    setWalk(null);
    setActive({ keyword, tier: tierOf(keyword) });
  };
  const todo = report.hits.filter((h) => !h.found && !isSkipped(h.keyword));
  const skippedMissing = report.hits.filter((h) => !h.found && isSkipped(h.keyword));
  const foundCount = report.hits.filter((h) => h.found).length;

  /** Moves on to the next keyword that is still red and not yet skipped, or finishes. */
  const advance = (queue: string[], total: number, done: number): void => {
    const live = scoreResume(useWizard.getState().resume ?? resume, job);
    const stillRed = new Set(live.hits.filter((h) => !h.found).map((h) => h.keyword));
    const skips = useWizard.getState().skippedKeywords.map((k) => k.toLowerCase());
    const rest = queue.filter((k) => stillRed.has(k) && !skips.includes(k.toLowerCase()));
    const next = rest[0];
    if (next === undefined) {
      setWalk(null);
      setActive(null);
      toast.success("Walked through every keyword.");
      return;
    }
    setWalk({ queue: rest.slice(1), total, done: done + 1 });
    setActive({ keyword: next, tier: tierOf(next) });
  };

  const fixAll = (): void => {
    const queue = todo.map((h) => h.keyword);
    const first = queue[0];
    if (first === undefined) return;
    setWalk({ queue: queue.slice(1), total: queue.length, done: 0 });
    setActive({ keyword: first, tier: tierOf(first) });
  };

  const resolved = (): void => {
    if (walk) {
      advance(walk.queue, walk.total, walk.done);
      return;
    }
    setActive(null);
  };

  return (
    <Card
      ref={card}
      tabIndex={-1}
      aria-labelledby="ats-title"
      role="region"
      className="space-y-3 outline-none"
      data-testid="ats-panel"
    >
      <div className="flex items-baseline justify-between gap-3">
        <CardTitle id="ats-title">ATS keyword coverage</CardTitle>
        <p className="text-sm font-semibold tabular-nums" data-testid="ats-score">
          {report.score}%
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={report.score}
        aria-label="Keyword coverage"
      >
        <div
          className="h-full rounded-full bg-accent-600 transition-all motion-reduce:transition-none"
          style={{ width: `${report.score}%` }}
        />
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400" data-testid="ats-summary">
        {foundCount} of {report.hits.length} keywords covered
        {skippedMissing.length > 0 && `, ${skippedMissing.length} marked as honest gaps`}.
      </p>
      <ul className="flex flex-wrap gap-2" aria-label="Job keywords">
        {report.hits.map((h) => {
          const skip = !h.found && isSkipped(h.keyword);
          const tone = cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
            h.found
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
              : skip
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                : "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
            popped.has(h.keyword) && "pill-pop",
          );
          const icon = h.found ? (
            <Check className="size-3" aria-hidden="true" />
          ) : (
            <X className="size-3" aria-hidden="true" />
          );
          const state = h.found ? "found" : skip ? "marked as a gap" : "missing";
          const label = (
            <>
              {icon}
              {h.keyword}
              <span className="sr-only">
                {" "}
                {state}, {h.tier === "must" ? "required" : "nice to have"}
              </span>
            </>
          );
          return (
            <li key={`${h.tier}-${h.keyword}`} data-found={h.found} data-skipped={skip}>
              {h.found ? (
                <span className={tone}>{label}</span>
              ) : (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  data-keyword={h.keyword}
                  onClick={(e) => {
                    open(h.keyword, e.currentTarget);
                  }}
                  className={cn(
                    tone,
                    "cursor-pointer underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500",
                  )}
                >
                  {label}
                  <span className="sr-only">. Press to add it truthfully.</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {report.missing.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Press a red keyword to add what you really did with it, or to say you have not used it.
            Only add skills that are true for you: an honest gap is fine, and a claim you cannot
            discuss in an interview is not.
          </p>
          {todo.length > 0 && (
            <Button size="sm" variant="secondary" onClick={fixAll} data-testid="fix-all">
              <ListChecks className="size-4" aria-hidden="true" />
              Fix all remaining ({todo.length})
            </Button>
          )}
        </div>
      )}
      <KeywordDialog
        target={active}
        onCloseAutoFocus={() => {
          // The pill may have turned green (and stopped being a button): fall back to the card.
          const from = opener.current;
          (from?.isConnected ? from : card.current)?.focus();
        }}
        position={walk ? { index: walk.done + 1, total: walk.total } : undefined}
        onResolved={resolved}
        onClose={() => {
          setActive(null);
          setWalk(null);
        }}
      />
    </Card>
  );
}
