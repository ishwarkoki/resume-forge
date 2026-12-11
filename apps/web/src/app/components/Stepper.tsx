import { Check } from "lucide-react";
import { cn } from "@/lib/cn.ts";
import { lockedReason, stepIndex } from "@/stores/gating.ts";
import { TRACK_STEPS, type Step, type Track } from "@/stores/wizard.ts";

const STEP_LABELS: Readonly<Record<Track, Readonly<Partial<Record<Step, string>>>>> = {
  tailor: {
    resume: "Resume",
    job: "Job",
    key: "AI key",
    interview: "Interview",
    editor: "Editor",
  },
  build: {
    notes: "Notes",
    sections: "Sections",
    key: "AI key",
    review: "Review",
    editor: "Editor",
  },
};

export function Stepper({
  current,
  allowed,
  onSelect,
  track = "tailor",
}: {
  current: Step;
  allowed: (s: Step) => boolean;
  onSelect: (s: Step) => void;
  track?: Track;
}) {
  const steps = TRACK_STEPS[track];
  const labels = STEP_LABELS[track];
  const idx = stepIndex(current, track);
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="flex items-center justify-center">
        {steps.map((s, i) => {
          const label = labels[s] ?? s;
          const ok = allowed(s);
          const done = i < idx;
          const active = s === current;
          const last = i === steps.length - 1;
          return (
            <li key={s} className="flex items-center">
              <button
                type="button"
                disabled={!ok}
                onClick={() => {
                  onSelect(s);
                }}
                aria-current={active ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${label}${done ? " (done)" : ""}`}
                title={ok ? label : lockedReason(s, track)}
                className={cn(
                  "group flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 text-sm font-medium transition-colors enabled:hover:text-slate-900 dark:enabled:hover:text-slate-50",
                  active
                    ? "font-semibold text-slate-900 dark:text-slate-50"
                    : "text-slate-600 dark:text-slate-400",
                  !ok && "cursor-not-allowed opacity-50",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs tabular-nums transition-colors duration-200",
                    active && "border-accent-600 bg-accent-600 font-bold text-slate-950",
                    done &&
                      !active &&
                      "border-accent-600/60 bg-accent-50 text-accent-700 dark:bg-accent-600/10 dark:text-accent-200",
                    !active && !done && "border-slate-300 dark:border-slate-700",
                  )}
                >
                  {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                </span>
                <span className={cn(!active && "hidden xl:inline")}>{label}</span>
              </button>
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "mx-1 h-px w-4 shrink-0 transition-colors duration-300 xl:w-8",
                    done ? "bg-accent-600" : "bg-slate-200 dark:bg-slate-800",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
