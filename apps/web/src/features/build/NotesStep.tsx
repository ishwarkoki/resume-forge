import { ArrowRight, ListPlus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";
import { StepNav } from "@/app/components/StepNav.tsx";
import { useGate } from "@/app/useGate.ts";
import { NOTES_EXAMPLE, NOTES_OUTLINE, NOTES_PRIVACY } from "./copy.ts";
import { useBuild } from "@/stores/build.ts";
import { MIN_NOTES_CHARS } from "@/stores/gating.ts";
import { useWizard } from "@/stores/wizard.ts";

const NOTES_LIMIT = 24_000;

export function NotesStep() {
  const notes = useBuild((s) => s.notes);
  const setNotes = useBuild((s) => s.setNotes);
  const setStep = useWizard((s) => s.setStep);
  const setTrack = useWizard((s) => s.setTrack);
  const { allowed } = useGate();
  const chars = notes.trim().length;
  const hint =
    chars < MIN_NOTES_CHARS
      ? `Add at least ${MIN_NOTES_CHARS} characters. A few lines about school and one project is enough.`
      : notes.length > NOTES_LIMIT
        ? "We read the first 24,000 characters."
        : `${notes.length.toLocaleString("en-US")} characters. Messy is fine.`;

  return (
    <>
      <div className="space-y-6 animate-rise">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl tracking-tight">
            Start from your notes.
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
            Paste everything: jobs, internships, projects, school, skills, links. Any order, any
            shape. We only use what you write here, and we ask before filling any gap.
          </p>
        </div>
        <Card className="space-y-3">
          <CardTitle>1. Your notes</CardTitle>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="build-notes" className="sr-only">
                Your notes
              </Label>
              {notes.trim() === "" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setNotes(NOTES_OUTLINE);
                  }}
                >
                  <ListPlus className="size-4" aria-hidden="true" />
                  Insert an outline
                </Button>
              )}
            </div>
            <Textarea
              id="build-notes"
              rows={14}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
              }}
              placeholder="e.g. barista at Blue Bottle, summer 2024. Built a Discord bot in Python for my club."
              aria-describedby="build-notes-hint"
              className="mt-1"
            />
            <FieldHint id="build-notes-hint">{hint}</FieldHint>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer py-2 font-medium text-slate-700 dark:text-slate-300">
              See an example
            </summary>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              A few lines per job or project is enough: what, where, when, and anything you remember
              about results.
            </p>
            <pre className="mt-2 font-sans overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-100 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
              {NOTES_EXAMPLE}
            </pre>
          </details>
          <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
            {NOTES_PRIVACY}
          </p>
          <button
            type="button"
            className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition-colors hover:decoration-accent-600 dark:text-slate-50 dark:decoration-slate-600"
            onClick={() => {
              setTrack("tailor");
            }}
          >
            Have a resume already? Tailor it instead
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </Card>
      </div>
      <StepNav>
        <Button
          disabled={!allowed("sections")}
          onClick={() => {
            setStep("sections");
          }}
        >
          Next
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </StepNav>
    </>
  );
}
