import { useState } from "react";
import { useBuild } from "@/stores/build.ts";

/** The user's own notes, kept beside the form of a built resume so they can check wording against them. */
export function NotesPanel() {
  const notes = useBuild((s) => s.notes);
  // Open beside the form on wide screens; collapsed on phones, where it would push the form away.
  const [open, setOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(min-width: 1024px)").matches,
  );
  if (!notes.trim()) return null;
  return (
    <details
      open={open}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
      }}
      className="rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200">
        Your notes
      </summary>
      <div
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="region"
        aria-label="Your notes"
        className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap text-slate-600 dark:text-slate-400"
      >
        {notes}
      </div>
    </details>
  );
}
