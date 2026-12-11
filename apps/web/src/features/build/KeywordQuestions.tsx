import { interviewProgress } from "@resume-forge/core";
import { useMemo } from "react";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";
import { cn } from "@/lib/cn.ts";
import { useBuild } from "@/stores/build.ts";

/** "The job asks for these": the same honest answer / "I have not used" controls as the interview. */
export function KeywordQuestions() {
  const questions = useBuild((s) => s.extraction?.keywordQuestions);
  const answers = useBuild((s) => s.answers);
  const skipped = useBuild((s) => s.skippedKeywords);
  const setAnswer = useBuild((s) => s.setAnswer);
  const setKeywordSkipped = useBuild((s) => s.setKeywordSkipped);
  const progress = useMemo(
    () => interviewProgress(questions ?? [], answers, skipped),
    [questions, answers, skipped],
  );
  if (!questions || questions.length === 0) return null;
  const isSkipped = (k: string): boolean =>
    skipped.some((s) => s.toLowerCase() === k.toLowerCase());

  return (
    <section aria-labelledby="kw-heading" className="space-y-4" data-testid="keyword-questions">
      <div>
        <h2 id="kw-heading" className="font-display text-lg font-bold tracking-tight">
          The job asks for these
        </h2>
        <p
          role="status"
          aria-live="polite"
          className="mt-1 text-sm text-slate-600 dark:text-slate-400"
        >
          {progress.left === 0
            ? "Every keyword is dealt with."
            : `${progress.left} keyword${progress.left === 1 ? "" : "s"} left. Answer only what is true; skip the rest.`}
        </p>
      </div>
      {questions.map((q, i) => {
        const id = `kwq-${q.id || i}`;
        return (
          <div key={id}>
            <Label htmlFor={id}>{q.q}</Label>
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
                        "min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-500",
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
    </section>
  );
}
