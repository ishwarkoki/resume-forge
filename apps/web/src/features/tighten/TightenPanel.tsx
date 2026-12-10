import {
  applyTightenEdits,
  collectTightenTargets,
  type Resume,
  type VettedEdit,
} from "@resume-forge/core";
import { Loader2, Scissors } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { keyReady } from "@/app/useGate.ts";
import { friendlyError } from "@/lib/errors.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { describeSavings, diffWords } from "./diff.ts";
import { useTighten } from "./useTighten.ts";
import { Words } from "./Words.tsx";

function describeLine(resume: Resume, id: string): string {
  if (id === "summary") return "Summary";
  const m = /^(experience|projects)\.(\d+)\./.exec(id);
  const i = Number(m?.[2] ?? -1);
  if (m?.[1] === "experience") {
    const e = resume.experience[i];
    return e ? [e.role, e.company].filter(Boolean).join(" at ") || `Role ${i + 1}` : "Experience";
  }
  const p = resume.projects[i];
  if (p && p.name.trim() !== "") return p.name;
  return `Project ${i + 1}`;
}

export function TightenPanel() {
  const resume = useWizard((s) => s.resume);
  const replaceResume = useWizard((s) => s.replaceResume);
  const apiKey = useSettings((s) => s.apiKey);
  const tighten = useTighten();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  if (!resume) return null;
  const ready = keyReady(apiKey);
  const result = tighten.data;

  const run = (): void => {
    setOpen(true);
    tighten.mutate(undefined, {
      onSuccess: (r) => {
        setPicked(new Set(r.suggestions.map((s) => s.id)));
      },
    });
  };

  const chosen: VettedEdit[] = result ? result.suggestions.filter((s) => picked.has(s.id)) : [];
  const savedChars = chosen.reduce((n, s) => n + (s.before.length - s.after.length), 0);

  const apply = (): void => {
    const current = useWizard.getState().resume;
    if (!current || chosen.length === 0) return;
    replaceResume(
      applyTightenEdits(
        current,
        chosen.map((c) => ({ id: c.id, text: c.after })),
      ),
    );
    setOpen(false);
    toast.success(`Tightened ${chosen.length} ${chosen.length === 1 ? "line" : "lines"}.`, {
      action: {
        label: "Undo",
        onClick: () => {
          // Restore only lines the user hasn't edited since, so later edits are never lost.
          const now = useWizard.getState().resume;
          if (!now) return;
          const text = new Map(collectTightenTargets(now).map((t) => [t.id, t.text]));
          const back = chosen
            .filter((c) => text.get(c.id) === c.after)
            .map((c) => ({ id: c.id, text: c.before }));
          replaceResume(applyTightenEdits(now, back));
        },
      },
    });
  };

  const status = tighten.isPending
    ? "Looking for lines to shorten..."
    : tighten.isError
      ? ""
      : result
        ? `${result.suggestions.length} suggestions ready to review.`
        : "";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p id="tighten-hint" className="text-sm text-slate-600 dark:text-slate-400">
        {ready
          ? "Over one page? The AI can shorten lines. Every number, tool and name stays the same."
          : "To shorten lines with AI, add your AI key in step 3."}
      </p>
      <Button variant="secondary" onClick={run} disabled={!ready} aria-describedby="tighten-hint">
        <Scissors className="size-4" aria-hidden="true" />
        Still too long? Tighten wording
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col">
          <DialogTitle>Tighten wording</DialogTitle>
          <DialogDescription>
            Same facts, fewer words. Nothing changes until you apply, and you can undo it.
          </DialogDescription>
          <p role="status" aria-live="polite" className="sr-only">
            {status}
          </p>

          {tighten.isPending && (
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Looking for lines to shorten...
            </p>
          )}

          {tighten.isError && (
            <div role="alert" className="mt-6 space-y-3 text-sm">
              <p className="text-red-600 dark:text-red-400">{friendlyError(tighten.error)}</p>
              <Button variant="secondary" size="sm" onClick={run}>
                Try again
              </Button>
            </div>
          )}

          {result?.suggestions.length === 0 && (
            <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
              {result.total === 0
                ? "There are no bullets or summary to shorten yet."
                : "Nothing could be shortened without risking a fact, so your wording is unchanged."}
              {result.dropped > 0 &&
                ` Dropped ${result.dropped} ${result.dropped === 1 ? "suggestion" : "suggestions"} that changed a fact or were not shorter.`}
            </p>
          )}

          {result && result.suggestions.length > 0 && (
            <>
              <ul className="mt-4 min-h-0 flex-1 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
                {result.suggestions.map((s) => {
                  const d = diffWords(s.before, s.after);
                  const id = `tighten-${s.id}`;
                  return (
                    <li key={s.id} className="py-3">
                      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps the checkbox and its text is in the nested spans */}
                      <label htmlFor={id} className="flex cursor-pointer gap-3">
                        <input
                          id={id}
                          type="checkbox"
                          className="mt-1 size-4 shrink-0 accent-accent-600"
                          checked={picked.has(s.id)}
                          onChange={(e) => {
                            setPicked((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(s.id);
                              else next.delete(s.id);
                              return next;
                            });
                          }}
                        />
                        <span className="min-w-0 space-y-1 text-sm">
                          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                            {describeLine(resume, s.id)}
                          </span>
                          <span className="block text-slate-600 dark:text-slate-400">
                            <span className="sr-only">Before: </span>
                            <Words segments={d.before} tone="removed" />
                          </span>
                          <span className="block text-slate-900 dark:text-slate-50">
                            <span className="sr-only">After: </span>
                            <Words segments={d.after} tone="added" />
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {describeSavings(savedChars)}
                {result.dropped > 0 &&
                  `. Dropped ${result.dropped} ${result.dropped === 1 ? "suggestion" : "suggestions"} that changed a fact or were not shorter.`}
              </p>
            </>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            {result && result.suggestions.length > 0 && (
              <Button onClick={apply} disabled={chosen.length === 0}>
                Apply selected ({chosen.length})
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
