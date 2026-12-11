import { interviewProgress, type Freedom } from "@resume-forge/core";
import { HeartHandshake } from "lucide-react";
import { useMemo } from "react";
import { RunPanel } from "@/components/RunPanel.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";
import { cn } from "@/lib/cn.ts";
import { useWizard } from "@/stores/wizard.ts";

const FREEDOM_OPTIONS: readonly { id: Freedom; title: string; body: string }[] = [
  {
    id: "strict",
    title: "Strict",
    body: "Only restate what your resume and answers say. Reorders and rewords with the job's vocabulary.",
  },
  {
    id: "reframe",
    title: "Reframe",
    body: "Re-angle real work toward this role and surface skills your answers confirm. Nothing new is added.",
  },
  {
    id: "bridge",
    title: "Bridge",
    body: "Like Reframe, plus small project ideas for your gaps. Ideas stay separate until you have actually built them.",
  },
];

export function InterviewStep({
  generating,
  error,
  onRetry,
}: {
  generating: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const analysis = useWizard((s) => s.analysis);
  const answers = useWizard((s) => s.answers);
  const freedom = useWizard((s) => s.freedom);
  const skipped = useWizard((s) => s.skippedKeywords);
  const setAnswer = useWizard((s) => s.setAnswer);
  const setKeywordSkipped = useWizard((s) => s.setKeywordSkipped);
  const setFreedom = useWizard((s) => s.setFreedom);

  const progress = useMemo(
    () => interviewProgress(analysis?.questions ?? [], answers, skipped),
    [analysis, answers, skipped],
  );
  if (!analysis) return null;
  const isSkipped = (k: string): boolean =>
    skipped.some((s) => s.toLowerCase() === k.toLowerCase());
  const done = progress.total - progress.left;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">A few honest questions</h1>
        <p className="mt-2 flex max-w-2xl items-start gap-2 text-slate-600 dark:text-slate-400">
          <HeartHandshake className="mt-1 size-4 shrink-0 text-accent-600" aria-hidden="true" />
          Answer only what is true. Skip anything that does not apply: a gap you name honestly is
          better than a claim you cannot defend in an interview.
        </p>
      </div>

      {analysis.gaps.length > 0 && (
        <Card>
          <CardTitle>Requirements not yet evidenced</CardTitle>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Gaps">
            {analysis.gaps.map((g) => (
              <li key={g}>
                <Badge tone="neutral">{g}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-5" data-testid="interview-card">
        <CardTitle>4. Interview</CardTitle>
        {progress.total > 0 && (
          <div className="space-y-2" data-testid="keyword-progress">
            <p role="status" aria-live="polite" className="text-sm font-medium">
              {progress.left === 0
                ? "Every keyword is dealt with. Generate when you are ready."
                : `${progress.left} keyword${progress.left === 1 ? "" : "s"} left`}
              <span className="ml-2 font-normal text-slate-600 dark:text-slate-400">
                ({done} of {progress.total} answered or skipped)
              </span>
            </p>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              role="progressbar"
              aria-label="Interview keyword progress"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={done}
            >
              <div
                className="h-full rounded-full bg-accent-600 transition-all motion-reduce:transition-none"
                style={{ width: `${(100 * done) / progress.total}%` }}
              />
            </div>
          </div>
        )}
        {analysis.questions.length === 0 && (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No follow-up questions this time. Pick how much freedom to allow and generate.
          </p>
        )}
        {analysis.questions.map((q, i) => {
          const id = `q-${q.id || i}`;
          return (
            <div key={id}>
              <Label htmlFor={id}>
                {i + 1}. {q.q}
              </Label>
              {q.why && <FieldHint id={`${id}-why`}>{q.why}</FieldHint>}
              <Textarea
                id={id}
                rows={3}
                className="mt-2"
                value={answers[q.id] ?? ""}
                aria-describedby={q.why ? `${id}-why` : undefined}
                onChange={(e) => {
                  setAnswer(q.id, e.target.value);
                }}
              />
              {q.keywords.length > 0 && (
                <ul
                  className="mt-2 flex flex-wrap gap-2"
                  aria-label={`Keywords in question ${i + 1}`}
                >
                  {q.keywords.map((k) => (
                    <li key={k}>
                      <button
                        type="button"
                        aria-pressed={isSkipped(k)}
                        onClick={() => {
                          setKeywordSkipped(k, !isSkipped(k));
                        }}
                        className={cn(
                          "min-h-9 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-500",
                          isSkipped(k)
                            ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-200"
                            : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800",
                        )}
                      >
                        {isSkipped(k) ? `${k}: marked as a gap (undo)` : `I have not used ${k}`}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </Card>

      <Card>
        <fieldset className="space-y-3">
          <legend className="text-base font-semibold">How much may we reword?</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {FREEDOM_OPTIONS.map((o) => (
              <label
                key={o.id}
                className={cn(
                  "cursor-pointer rounded-xl border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500",
                  freedom === o.id
                    ? "border-accent-500 bg-accent-50 dark:bg-accent-600/10"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-700",
                )}
              >
                <input
                  type="radio"
                  name="freedom"
                  value={o.id}
                  checked={freedom === o.id}
                  onChange={() => {
                    setFreedom(o.id);
                  }}
                  className="sr-only"
                />
                <span className="block font-semibold">{o.title}</span>
                <span className="mt-1 block text-slate-600 dark:text-slate-300">{o.body}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <RunPanel
        pending={generating}
        pendingMessage="Writing your resume and cover letter..."
        error={error}
        onRetry={onRetry}
      />
    </div>
  );
}
