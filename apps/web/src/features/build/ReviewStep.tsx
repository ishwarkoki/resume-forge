import {
  extractionIsEmpty,
  getField,
  SECTION_IDS,
  SECTION_TITLES,
  unresolvedMissing,
  type BuildExtraction,
  type NoteQuestion,
  type SectionId,
} from "@resume-forge/core";
import { PenLine, TriangleAlert, Wand2 } from "lucide-react";
import type { ReactNode } from "react";
import { RunPanel } from "@/components/RunPanel.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { StatusLine } from "@/components/ui/status-line.tsx";
import { StepNav } from "@/app/components/StepNav.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { prevStep } from "@/stores/gating.ts";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";
import { REPLACE_WARNING } from "./copy.ts";
import { KeywordQuestions } from "./KeywordQuestions.tsx";
import { ReviewEntry, type ReviewField } from "./ReviewEntry.tsx";
import { checkCount, entryOf } from "./review.ts";
import { usePolish, writeItMyself } from "./usePolish.ts";

const BASICS: ReviewField[] = [
  { path: "basics.name", label: "Name" },
  { path: "basics.email", label: "Email" },
  { path: "basics.phone", label: "Phone" },
  { path: "basics.location", label: "Location" },
];

const dash = (a: string, b: string): string => [a, b].filter((x) => x.trim()).join(" at ");

interface Block {
  key: string;
  heading: string;
  node: ReactNode;
}

/** What is still open on one entry, in a few words: "company, dates". */
function openDetail(ex: BuildExtraction, key: string, state: ReviewSlice): string {
  const label = (path: string): string => {
    const seg = path.split(".").pop() ?? "";
    return seg === "bullets" || /^\d+$/.test(seg) ? "a line" : seg;
  };
  const parts = new Set<string>();
  for (const f of ex.flags) {
    if (entryOf(f.path) === key && !state.dismissed.includes(f.id)) parts.add(label(f.path));
  }
  for (const q of unresolvedMissing(ex, state.blanks, state.removed)) {
    if (entryOf(q.path) === key && !getField(ex.profile, q.path)?.trim()) parts.add(label(q.path));
  }
  return [...parts].join(", ");
}

interface ReviewSlice {
  blanks: string[];
  removed: string[];
  dismissed: string[];
}

function jumpTo(key: string): void {
  document.getElementById(`rv-entry-${key}`)?.scrollIntoView({ block: "start" });
}

export function ReviewStep() {
  const ex = useBuild((s) => s.extraction);
  const answers = useBuild((s) => s.answers);
  const blanks = useBuild((s) => s.blanks);
  const removed = useBuild((s) => s.removed);
  const dismissed = useBuild((s) => s.dismissed);
  const hidden = useBuild((s) => s.hidden);
  const order = useBuild((s) => s.order);
  const setAnswer = useBuild((s) => s.setAnswer);
  const setSections = useBuild((s) => s.setSections);
  const hasResume = useWizard((s) => s.resume !== null);
  const setStep = useWizard((s) => s.setStep);
  const polish = usePolish();
  if (!ex) return null;

  const empty = extractionIsEmpty(ex.profile);
  const back = prevStep("review", "build");
  const p = ex.profile;
  const modelQuestions = ex.questions.filter((q: NoteQuestion) => q.kind === "model");

  const run = (): void => {
    polish.mutate();
  };

  const blocksFor: Record<SectionId, () => Block[]> = {
    summary: () =>
      p.summary.trim() === ""
        ? []
        : [
            {
              key: "summary",
              heading: SECTION_TITLES.summary,
              node: (
                <ReviewEntry
                  key="summary"
                  entryKey="summary"
                  heading={SECTION_TITLES.summary}
                  fields={[{ path: "summary", label: "Summary", multiline: true }]}
                />
              ),
            },
          ],
    experience: () =>
      p.experience.map((e, i) => {
        const key = `experience.${String(i)}`;
        const heading = dash(e.role, e.company) || `Experience ${String(i + 1)}`;
        return {
          key,
          heading,
          node: (
            <ReviewEntry
              key={key}
              entryKey={key}
              heading={heading}
              fields={[
                { path: `${key}.role`, label: "Role" },
                { path: `${key}.company`, label: "Company" },
                { path: `${key}.location`, label: "Location" },
                { path: `${key}.dates`, label: "Dates" },
              ]}
              bullets
              removable
            />
          ),
        };
      }),
    projects: () =>
      p.projects.map((e, i) => {
        const key = `projects.${String(i)}`;
        const heading = e.name || `Project ${String(i + 1)}`;
        return {
          key,
          heading,
          node: (
            <ReviewEntry
              key={key}
              entryKey={key}
              heading={heading}
              fields={[
                { path: `${key}.name`, label: "Name" },
                { path: `${key}.tech`, label: "Tools" },
                { path: `${key}.dates`, label: "Dates" },
                { path: `${key}.link`, label: "Link" },
              ]}
              bullets
              removable
            />
          ),
        };
      }),
    education: () =>
      p.education.map((e, i) => {
        const key = `education.${String(i)}`;
        const heading = e.school || `Education ${String(i + 1)}`;
        return {
          key,
          heading,
          node: (
            <ReviewEntry
              key={key}
              entryKey={key}
              heading={heading}
              fields={[
                { path: `${key}.school`, label: "School" },
                { path: `${key}.degree`, label: "Degree" },
                { path: `${key}.location`, label: "Location" },
                { path: `${key}.dates`, label: "Dates" },
                { path: `${key}.details`, label: "Details" },
              ]}
              removable
            />
          ),
        };
      }),
    skills: () =>
      p.skills.length > 0 || ex.flags.some((f) => f.kind === "dropped_skill")
        ? [
            {
              key: "skills",
              heading: SECTION_TITLES.skills,
              node: (
                <ReviewEntry
                  key="skills"
                  entryKey="skills"
                  heading={SECTION_TITLES.skills}
                  fields={p.skills.map((g, i) => ({
                    path: `skills.${String(i)}.items`,
                    label: g.category.trim() || "Skills",
                  }))}
                />
              ),
            },
          ]
        : [],
    certifications: () =>
      p.certifications.length > 0 || ex.flags.some((f) => f.path.startsWith("certifications"))
        ? [
            {
              key: "certifications",
              heading: SECTION_TITLES.certifications,
              node: (
                <ReviewEntry
                  key="certifications"
                  entryKey="certifications"
                  heading={SECTION_TITLES.certifications}
                  fields={p.certifications.map((_, i) => ({
                    path: `certifications.${String(i)}`,
                    label: `Item ${String(i + 1)}`,
                  }))}
                />
              ),
            },
          ]
        : [],
  };

  // The order picked on the Sections step, with any section it did not mention appended.
  const sections = [...order, ...SECTION_IDS.filter((id) => !order.includes(id))].filter(
    (id, i, all) => all.indexOf(id) === i,
  );
  const shown: Block[] = [];
  const collapsed: { id: SectionId; count: number }[] = [];
  const hiddenKeys: string[] = [];
  const plan = sections.map((id) => ({ id, blocks: blocksFor[id]() }));
  for (const { id, blocks } of plan) {
    if (hidden.includes(id)) {
      hiddenKeys.push(...blocks.map((b) => b.key));
      if (blocks.length > 0) collapsed.push({ id, count: blocks.length });
    } else {
      shown.push(...blocks);
    }
  }

  const count = checkCount(ex, {
    answers,
    blanks,
    removed: [...removed, ...hiddenKeys],
    dismissed,
  });
  const slice: ReviewSlice = { blanks, removed: [...removed, ...hiddenKeys], dismissed };
  const jumps = [{ key: "basics", heading: "Contact" }, ...shown]
    .filter((b) => !removed.includes(b.key))
    .map((b) => ({ key: b.key, heading: b.heading, detail: openDetail(ex, b.key, slice) }))
    .filter((b) => b.detail !== "");

  return (
    <>
      <div className="space-y-6 animate-rise">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {empty ? (
              <>We couldn&apos;t find much in your notes.</>
            ) : (
              <>Here&apos;s what we understood.</>
            )}
          </h1>
          {!empty && (
            <>
              <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
                Fix anything we got wrong. Blank fields stay blank on your resume: we never guess
                dates, employers or numbers.
              </p>
              <StatusLine
                className="mt-3 font-medium text-slate-800 dark:text-slate-200"
                message={
                  count === 0
                    ? "Nothing left to check. Draft when ready."
                    : `${String(count)} ${count === 1 ? "thing" : "things"} to check`
                }
              />
              {jumps.length > 0 && (
                <ul aria-label="Jump to what needs checking" className="mt-1 space-y-1 text-sm">
                  {jumps.map((j) => (
                    <li key={j.key}>
                      <a
                        href={`#rv-entry-${j.key}`}
                        onClick={(e) => {
                          e.preventDefault();
                          jumpTo(j.key);
                        }}
                        className="inline-flex min-h-6 items-center rounded text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-accent-600 dark:text-slate-50 dark:decoration-slate-600"
                      >
                        {j.heading}: {j.detail}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        {empty && (
          <div
            role="note"
            className="space-y-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <p className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                No jobs, projects or schooling came through. Add where you worked or studied and
                roughly when, then read your notes again.
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setStep("notes");
                }}
              >
                Back to notes
              </Button>
              <Button size="sm" variant="secondary" onClick={writeItMyself}>
                <PenLine className="size-4" aria-hidden="true" />
                Write it myself
              </Button>
            </div>
          </div>
        )}

        <fieldset disabled={polish.isPending} className="m-0 min-w-0 space-y-6 border-0 p-0">
          <legend className="sr-only">Your reviewed notes</legend>
          {!empty && <ReviewEntry entryKey="basics" heading="Contact" fields={BASICS} />}

          {shown.map((b) => b.node)}

          {collapsed.map(({ id, count: n }) => (
            <p
              key={id}
              className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600 dark:text-slate-400"
            >
              <span>
                {SECTION_TITLES[id]} (hidden, {n} {n === 1 ? "entry" : "entries"})
              </span>
              <span aria-hidden="true">&middot;</span>
              <Button
                size="sm"
                variant="ghost"
                className="min-h-9"
                onClick={() => {
                  setSections(
                    sections,
                    hidden.filter((h) => h !== id),
                  );
                }}
              >
                Show<span className="sr-only"> {SECTION_TITLES[id]}</span>
              </Button>
            </p>
          ))}

          {modelQuestions.length > 0 && (
            <Card className="space-y-4">
              <CardTitle className="text-base">A few questions</CardTitle>
              {modelQuestions.map((q) => (
                <div key={q.id}>
                  <Label htmlFor={`rv-${q.id}`}>{q.q}</Label>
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
            </Card>
          )}

          {ex.job && (
            <Card>
              <KeywordQuestions />
            </Card>
          )}
        </fieldset>

        <RunPanel
          pending={polish.isPending}
          pendingMessage="Drafting from your notes..."
          error={polish.isError ? friendlyError(polish.error) : null}
          onRetry={run}
        />
      </div>
      <StepNav
        onBack={
          back
            ? () => {
                if (!polish.isPending) setStep(back);
              }
            : undefined
        }
        note={hasResume ? REPLACE_WARNING : undefined}
      >
        <Button disabled={empty || polish.isPending} onClick={run}>
          <Wand2 className="size-4" aria-hidden="true" />
          {polish.isPending ? "Drafting from your notes..." : "Draft my resume"}
        </Button>
      </StepNav>
    </>
  );
}
