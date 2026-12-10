import { TEMPLATES, type TemplateId } from "@resume-forge/core";
import { cn } from "@/lib/cn.ts";

/** Tiny wireframes so each style is recognisable at a glance. */
function Thumb({ id }: { id: TemplateId }) {
  const line = "h-[3px] rounded-full bg-current opacity-30";
  const head = "h-[3px] rounded-full bg-current opacity-80";
  if (id === "deedy") {
    return (
      <div className="flex h-full flex-col gap-1.5 p-1.5">
        <div className="h-1.5 w-1/2 rounded-full bg-accent-600" />
        <div className="flex flex-1 gap-1.5">
          <div className="flex w-1/3 flex-col gap-1">
            <div className={cn(head, "w-3/4")} />
            <div className={line} />
            <div className={line} />
            <div className={cn(head, "w-3/4")} />
            <div className={line} />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <div className={cn(head, "w-1/2")} />
            <div className={line} />
            <div className={line} />
            <div className={cn(line, "w-4/5")} />
            <div className={cn(head, "w-1/2")} />
            <div className={line} />
          </div>
        </div>
      </div>
    );
  }
  const centered = id === "classic" || id === "harvard";
  return (
    <div className="flex h-full flex-col gap-1 p-1.5">
      <div
        className={cn(
          "h-1.5 rounded-full",
          centered ? "mx-auto w-1/2 bg-current opacity-80" : "w-1/2 bg-accent-600",
        )}
      />
      <div className={cn(line, centered ? "mx-auto w-2/3" : "w-2/3")} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="mt-0.5 flex flex-col gap-1">
          <div className={cn(head, id === "classic" && "w-full", id !== "classic" && "w-2/5")} />
          {id === "classic" && <div className="-mt-0.5 h-px w-full bg-current opacity-60" />}
          <div className={line} />
          <div className={cn(line, "w-4/5")} />
        </div>
      ))}
    </div>
  );
}

export function TemplatePicker({
  value,
  onChange,
}: {
  value: TemplateId;
  onChange: (id: TemplateId) => void;
}) {
  const current = TEMPLATES.find((t) => t.id === value);
  return (
    <div>
      <div role="radiogroup" aria-label="Resume style" className="grid grid-cols-4 gap-2">
        {TEMPLATES.map((t) => {
          const on = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                onChange(t.id);
              }}
              className={cn(
                "group rounded-lg border p-1.5 text-left transition-all duration-200 ease-(--ease-spring) hover:-translate-y-0.5",
                on
                  ? "border-accent-600 bg-accent-50 shadow-[0_6px_20px_-8px_rgb(255_214_10/0.7)] dark:bg-accent-600/10"
                  : "border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600",
              )}
            >
              <div
                className={cn(
                  "aspect-[8.5/9] overflow-hidden rounded-[4px] bg-white text-slate-900 ring-1 ring-slate-900/10",
                  "dark:ring-white/10",
                )}
                aria-hidden="true"
              >
                <Thumb id={t.id} />
              </div>
              <p className="mt-1.5 px-0.5 text-xs font-semibold text-slate-900 dark:text-slate-50">
                {t.name}
              </p>
            </button>
          );
        })}
      </div>
      {current && (
        <p className="mt-2 min-h-8 text-xs text-slate-500 dark:text-slate-400">
          {current.blurb}
          {current.columns === 2 &&
            " Some older applicant-tracking systems read two columns out of order, so use it for human readers or modern ATS."}
        </p>
      )}
    </div>
  );
}
