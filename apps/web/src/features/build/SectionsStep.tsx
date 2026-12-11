import {
  PRESET_IDS,
  SECTION_PRESETS,
  SECTION_TITLES,
  type PresetId,
  type SectionId,
} from "@resume-forge/core";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldError, FieldHint, Label } from "@/components/ui/label.tsx";
import { StatusLine } from "@/components/ui/status-line.tsx";
import { StepNav } from "@/app/components/StepNav.tsx";
import { useGate } from "@/app/useGate.ts";
import { cn } from "@/lib/cn.ts";
import { MIN_JOB_CHARS } from "@/stores/gating.ts";
import { useBuild } from "@/stores/build.ts";
import { prevStep } from "@/stores/gating.ts";
import { useWizard } from "@/stores/wizard.ts";
import { PRESET_DESCRIPTIONS, SECTIONS_HINT } from "./copy.ts";

export function SectionsStep() {
  const preset = useBuild((s) => s.preset);
  const order = useBuild((s) => s.order);
  const hidden = useBuild((s) => s.hidden);
  const jobOpen = useBuild((s) => s.jobOpen);
  const jobText = useBuild((s) => s.jobText);
  const setPreset = useBuild((s) => s.setPreset);
  const setSections = useBuild((s) => s.setSections);
  const setJobOpen = useBuild((s) => s.setJobOpen);
  const setJobText = useBuild((s) => s.setJobText);
  const setStep = useWizard((s) => s.setStep);
  const { allowed } = useGate();
  const [moved, setMoved] = useState("");
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusTarget = useRef<{ id: SectionId; dir: "up" | "down" } | null>(null);

  // After a move, keep focus on the moved row (its other arrow when this one hit the end).
  useEffect(() => {
    const t = focusTarget.current;
    if (!t) return;
    focusTarget.current = null;
    const idx = order.indexOf(t.id);
    const same = buttons.current.get(`${t.id}:${t.dir}`);
    const other = buttons.current.get(`${t.id}:${t.dir === "up" ? "down" : "up"}`);
    const atEnd = t.dir === "up" ? idx === 0 : idx === order.length - 1;
    (atEnd ? other : same)?.focus();
  }, [order]);

  const move = (id: SectionId, dir: "up" | "down"): void => {
    const i = order.indexOf(id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= order.length) return;
    const next = [...order];
    const [item] = next.splice(i, 1);
    if (!item) return;
    next.splice(j, 0, item);
    focusTarget.current = { id, dir };
    setMoved(`${SECTION_TITLES[id]} moved to position ${j + 1}`);
    setSections(next, [...hidden]);
  };
  const toggle = (id: SectionId): void => {
    setSections([...order], hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id]);
  };

  const jobChars = jobText.trim().length;
  const jobShort = jobChars > 0 && jobChars < MIN_JOB_CHARS;
  const back = prevStep("sections", "build");

  return (
    <>
      <div className="space-y-6 animate-rise">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            What should your resume include?
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
            Pick the closest fit, then adjust. You can still reorder and hide sections in the
            editor.
          </p>
        </div>

        <Card className="space-y-4">
          <CardTitle>2. Sections</CardTitle>
          <fieldset>
            <legend className="sr-only">Starting point</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {PRESET_IDS.map((id: PresetId) => (
                <label
                  key={id}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500",
                    preset === id
                      ? "border-accent-500 bg-accent-50 dark:bg-accent-600/10"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700",
                  )}
                >
                  <input
                    type="radio"
                    name="preset"
                    value={id}
                    checked={preset === id}
                    onChange={() => {
                      setPreset(id);
                    }}
                    className="sr-only"
                  />
                  <span className="block font-semibold">{SECTION_PRESETS[id].label}</span>
                  <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">
                    {PRESET_DESCRIPTIONS[id]}
                  </span>
                </label>
              ))}
            </div>
            {preset === "custom" && (
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="rounded-full border border-accent-500 bg-accent-50 px-2 py-0.5 font-semibold text-slate-900 dark:bg-accent-600/10 dark:text-slate-50">
                  Custom
                </span>
                You changed the order or hidden sections.
              </p>
            )}
          </fieldset>

          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {order.map((id, i) => {
              const title = SECTION_TITLES[id];
              return (
                <li key={id} className="flex items-center gap-3 px-3 py-2">
                  <label className="flex min-h-9 flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent-600"
                      checked={!hidden.includes(id)}
                      onChange={() => {
                        toggle(id);
                      }}
                    />
                    {title}
                  </label>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${title} up`}
                    disabled={i === 0}
                    ref={(el: HTMLButtonElement | null) => {
                      if (el) buttons.current.set(`${id}:up`, el);
                      else buttons.current.delete(`${id}:up`);
                    }}
                    onClick={() => {
                      move(id, "up");
                    }}
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${title} down`}
                    disabled={i === order.length - 1}
                    ref={(el: HTMLButtonElement | null) => {
                      if (el) buttons.current.set(`${id}:down`, el);
                      else buttons.current.delete(`${id}:down`);
                    }}
                    onClick={() => {
                      move(id, "down");
                    }}
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
          <StatusLine message={moved} />
          <p className="text-xs text-slate-500 dark:text-slate-400">{SECTIONS_HINT}</p>
        </Card>

        <Card>
          <details
            open={jobOpen}
            onToggle={(e) => {
              setJobOpen(e.currentTarget.open);
            }}
          >
            <summary className="cursor-pointer py-2 text-base font-semibold">
              Aiming at a specific job? (optional)
            </summary>
            <div className="mt-3">
              <Label htmlFor="build-job">Job posting (optional)</Label>
              <Textarea
                id="build-job"
                rows={10}
                className="mt-1"
                value={jobText}
                onChange={(e) => {
                  setJobText(e.target.value);
                }}
                aria-describedby="build-job-hint"
                aria-invalid={jobShort ? true : undefined}
              />
              {jobShort ? (
                <FieldError id="build-job-hint">
                  Paste the full posting, or clear this box.
                </FieldError>
              ) : (
                <FieldHint id="build-job-hint">
                  Add the posting to get the keyword check and a cover letter. Skip it for a general
                  resume.
                </FieldHint>
              )}
            </div>
          </details>
        </Card>
      </div>
      <StepNav
        onBack={
          back
            ? () => {
                setStep(back);
              }
            : undefined
        }
      >
        <Button
          disabled={!allowed("key")}
          onClick={() => {
            setStep("key");
          }}
        >
          Next
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </StepNav>
    </>
  );
}
