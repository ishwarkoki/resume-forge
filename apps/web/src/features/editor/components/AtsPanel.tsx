import { scoreResume, type Job, type Resume } from "@resume-forge/core";
import { Check, X } from "lucide-react";
import { useMemo } from "react";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { cn } from "@/lib/cn.ts";

export function AtsPanel({ resume, job }: { resume: Resume; job: Job }) {
  const report = useMemo(() => scoreResume(resume, job), [resume, job]);
  if (report.hits.length === 0) return null;
  return (
    <Card aria-labelledby="ats-title" role="region" className="space-y-3">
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
          className="h-full rounded-full bg-accent-600 transition-all"
          style={{ width: `${report.score}%` }}
        />
      </div>
      <ul className="flex flex-wrap gap-2">
        {report.hits.map((h) => (
          <li
            key={`${h.tier}-${h.keyword}`}
            data-found={h.found}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
              h.found
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
            )}
          >
            {h.found ? (
              <Check className="size-3" aria-hidden="true" />
            ) : (
              <X className="size-3" aria-hidden="true" />
            )}
            {h.keyword}
            <span className="sr-only">
              {h.found ? " found" : " missing"}, {h.tier === "must" ? "required" : "nice to have"}
            </span>
          </li>
        ))}
      </ul>
      {report.missing.length > 0 && (
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Red means the keyword is missing from your resume. Only add skills that are true for you:
          an honest gap is fine, and a claim you cannot discuss in an interview is not.
        </p>
      )}
    </Card>
  );
}
