import { getField, type NoteFlag, type NoteQuestion } from "@resume-forge/core";
import { EyeOff, Plus, Trash2, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Input, Textarea } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { useBuild } from "@/stores/build.ts";
import { entryOf } from "./review.ts";

export interface ReviewField {
  path: string;
  label: string;
  multiline?: boolean;
}

/** Writes a removed fact back, because the user said it is true. Never runs on its own. */
function restore(flag: NoteFlag): void {
  const b = useBuild.getState();
  const profile = b.extraction?.profile;
  if (!profile) return;
  const [head = ""] = flag.path.split(".");
  if (flag.kind === "unsupported_value") {
    b.setField(flag.path, flag.value);
  } else if (flag.kind === "dropped_line") {
    if (head === "experience" || head === "projects") {
      const n = Number(flag.path.split(".")[1]);
      const bullets = (head === "experience" ? profile.experience : profile.projects)[n]?.bullets;
      b.setField(`${flag.path}.bullets.${bullets?.length ?? 0}`, flag.value);
    } else if (head === "certifications") {
      b.setField(`certifications.${profile.certifications.length}`, flag.value);
    }
  } else if (profile.skills[0]) {
    const current = getField(profile, "skills.0.items") ?? "";
    b.setField("skills.0.items", current ? `${current}, ${flag.value}` : flag.value);
  } else {
    // No skills group yet: start one from the restored skills.
    const items = flag.value
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    useBuild.setState((s) =>
      s.extraction
        ? {
            extraction: {
              ...s.extraction,
              profile: { ...s.extraction.profile, skills: [{ category: "", items }] },
            },
          }
        : s,
    );
  }
  b.dismissFlag(flag.id);
}

function FlagRow({ flag }: { flag: NoteFlag }) {
  const dismissFlag = useBuild((s) => s.dismissFlag);
  const showValue = flag.kind !== "unsupported_value" && !flag.message.includes(flag.value);
  return (
    <li
      data-testid="flag"
      className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <span className="flex min-w-0 basis-full items-start gap-2 sm:flex-1 sm:basis-0">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">
          {flag.message}
          {showValue && <span className="mt-1 block italic">&ldquo;{flag.value}&rdquo;</span>}
        </span>
      </span>
      <span className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="min-h-9 !text-slate-900 dark:!text-slate-50"
          onClick={() => {
            restore(flag);
          }}
        >
          It&apos;s true, keep it
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-h-9 !text-amber-900 hover:!text-amber-950 dark:!text-amber-100 dark:hover:!text-amber-50"
          onClick={() => {
            dismissFlag(flag.id);
          }}
        >
          {flag.kind === "unsupported_value" ? "Keep it blank" : "Leave it out"}
        </Button>
      </span>
    </li>
  );
}

function FieldInput({
  field,
  heading,
  missing,
}: {
  field: ReviewField;
  heading: string;
  missing: boolean;
}) {
  const value = useBuild((s) =>
    s.extraction ? (getField(s.extraction.profile, field.path) ?? "") : "",
  );
  const blank = useBuild((s) => s.blanks.includes(field.path));
  const setField = useBuild((s) => s.setField);
  const toggleBlank = useBuild((s) => s.toggleBlank);
  const id = `rv-${field.path}`;
  const Control = field.multiline ? Textarea : Input;
  const gap = missing && !blank && value.trim() === "";
  return (
    <div className={field.multiline ? "sm:col-span-2" : undefined}>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs">
          {field.label}
          <span className="sr-only"> for {heading}</span>
        </Label>
        {missing && value.trim() === "" && (
          <button
            type="button"
            aria-pressed={blank}
            onClick={() => {
              toggleBlank(field.path);
            }}
            className="min-h-9 rounded-md px-2 text-xs font-medium text-slate-600 underline aria-pressed:bg-slate-200 aria-pressed:no-underline dark:text-slate-300 dark:aria-pressed:bg-slate-800"
          >
            Leave blank
          </button>
        )}
      </div>
      <Control
        id={id}
        className={
          gap
            ? "mt-1 border-amber-400 bg-amber-50/60 dark:border-amber-500/50 dark:bg-amber-500/5"
            : "mt-1"
        }
        value={value}
        placeholder={missing ? `Add ${field.label.toLowerCase()}` : field.label}
        onChange={(e) => {
          setField(field.path, e.target.value);
        }}
        {...(field.multiline ? { rows: 3 } : {})}
      />
    </div>
  );
}

/**
 * One block of the reviewed profile: its fact fields, its lines, what we removed from it and the
 * questions about it. `removable` blocks (jobs, projects, schools) can be left out entirely.
 */
export function ReviewEntry({
  entryKey,
  heading,
  fields,
  bullets = false,
  removable = false,
  children,
}: {
  entryKey: string;
  heading: string;
  fields: readonly ReviewField[];
  bullets?: boolean;
  removable?: boolean;
  children?: ReactNode;
}) {
  const ex = useBuild((s) => s.extraction);
  const removed = useBuild((s) => s.removed.includes(entryKey));
  const dismissed = useBuild((s) => s.dismissed);
  const answers = useBuild((s) => s.answers);
  const toggleRemoved = useBuild((s) => s.toggleRemoved);
  const addBullet = useBuild((s) => s.addBullet);
  const removeBullet = useBuild((s) => s.removeBullet);
  const setField = useBuild((s) => s.setField);
  const setAnswer = useBuild((s) => s.setAnswer);
  if (!ex) return null;

  const flags = ex.flags.filter((f) => entryOf(f.path) === entryKey && !dismissed.includes(f.id));
  const questions = ex.questions.filter(
    (q) => q.kind !== "missing" && q.kind !== "model" && entryOf(q.path) === entryKey,
  );
  const missing = new Set(ex.questions.filter((q) => q.kind === "missing").map((q) => q.path));
  const n = Number(entryKey.split(".")[1]);
  const lines = !bullets
    ? []
    : ((entryKey.startsWith("experience") ? ex.profile.experience : ex.profile.projects)[n]
        ?.bullets ?? []);

  return (
    <Card
      id={`rv-entry-${entryKey}`}
      className="scroll-mt-24 space-y-4"
      data-testid="review-entry"
      data-entry={entryKey}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="min-w-0 break-words text-base">{heading}</CardTitle>
        {removable && (
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={removed}
            className="min-h-9"
            onClick={() => {
              toggleRemoved(entryKey);
            }}
          >
            <EyeOff className="size-4" aria-hidden="true" />
            Leave out
          </Button>
        )}
      </div>
      {removed ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          <Badge tone="neutral">Left out</Badge> This will not be on your resume. Press &ldquo;Leave
          out&rdquo; again to put it back.
        </p>
      ) : (
        <>
          {flags.length > 0 && (
            <ul className="space-y-2" aria-label={`Removed from ${heading}`}>
              {flags.map((f) => (
                <FlagRow key={f.id} flag={f} />
              ))}
            </ul>
          )}
          {fields.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((f) => (
                <FieldInput
                  key={f.path}
                  field={f}
                  heading={heading}
                  missing={missing.has(f.path)}
                />
              ))}
            </div>
          )}
          {bullets && (
            <div className="space-y-2">
              {lines.map((line, m) => {
                const path = `${entryKey}.bullets.${String(m)}`;
                const id = `rv-${path}`;
                return (
                  <div key={path} className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1 basis-60">
                      <Label htmlFor={id} className="sr-only">
                        Line {m + 1} for {heading}
                      </Label>
                      <Textarea
                        id={id}
                        rows={2}
                        value={line}
                        onChange={(e) => {
                          setField(path, e.target.value);
                        }}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-9"
                      aria-describedby={id}
                      onClick={() => {
                        removeBullet(path);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Remove line
                    </Button>
                  </div>
                );
              })}
              <Button
                size="sm"
                variant="secondary"
                className="min-h-9"
                onClick={() => {
                  addBullet(entryKey);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add a line
              </Button>
            </div>
          )}
          {questions.map((q: NoteQuestion) => (
            <div key={q.id}>
              <Label htmlFor={`rv-${q.id}`}>
                {q.q}
                {q.optional && (
                  <span className="font-normal text-slate-600 dark:text-slate-400">
                    {" "}
                    (optional)
                  </span>
                )}
              </Label>
              <Textarea
                id={`rv-${q.id}`}
                rows={2}
                className="mt-1"
                placeholder={q.placeholder}
                value={answers[q.id] ?? ""}
                onChange={(e) => {
                  setAnswer(q.id, e.target.value);
                }}
              />
            </div>
          ))}
          {children}
        </>
      )}
    </Card>
  );
}
