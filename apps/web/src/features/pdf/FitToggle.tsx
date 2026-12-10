import { cn } from "@/lib/cn.ts";

/** Switch for "shrink spacing and text, down to a readable floor, until the resume is one page". */
export function FitToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="mt-4 flex items-start justify-between gap-4">
      <div>
        <p id="fit-label" className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Fit to 1 page
        </p>
        <p id="fit-help" className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Tightens spacing and text size until it fits. Text never goes below 9pt.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby="fit-label"
        aria-describedby="fit-help"
        onClick={() => {
          onChange(!checked);
        }}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors",
          checked
            ? "border-accent-600 bg-accent-600"
            : "border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-0.5 size-4.5 rounded-full bg-white shadow-sm transition-[left] duration-150 dark:bg-slate-50",
            checked ? "left-5.5 bg-slate-950!" : "left-0.5",
          )}
        />
      </button>
    </div>
  );
}
