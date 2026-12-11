import { extractionIsEmpty, SECTION_TITLES, type NoteQuestion } from "@resume-forge/core";
import { Wand2 } from "lucide-react";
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
import { checkCount } from "./review.ts";
import { usePolish } from "./usePolish.ts";

const BASICS: ReviewField[] = [
  { path: "basics.name", label: "Name" },
  { path: "basics.email", label: "Email" },
  { path: "basics.phone", label: "Phone" },
  { path: "basics.location", label: "Location" },
];

const dash = (a: string, b: string): string => [a, b].filter((x) => x.trim()).join(" at ");

export function ReviewStep() {
  const ex = useBuild((s) => s.extraction);
  const answers = useBuild((s) => s.answers);
  const blanks = useBuild((s) => s.blanks);
  const removed = useBuild((s) => s.removed);
  const dismissed = useBuild((s) => s.dismissed);
  const hidden = useBuild((s) => s.hidden);
  const setAnswer = useBuild((s) => s.setAnswer);
  const hasResume = useWizard((s) => s.resume !== null);
  const setStep = useWizard((s) => s.setStep);
  const polish = usePolish();
  if (!ex) return null;

  const empty = extractionIsEmpty(ex.profile);
  const count = checkCount(ex, { answers, blanks, removed, dismissed });
  const back = prevStep("review", "build");
  const p = ex.profile;
  const modelQuestions = ex.questions.filter((q: NoteQuestion) => q.kind === "model");
  const showSummary = !hidden.includes("summary");

  const run = (): void => {
    polish.mutate();
  };

  return (
    <>
      <div className="space-y-6 animate-rise">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Here&apos;s what we understood.</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
            Fix anything we got wrong. Blank fields stay blank on your resume: we never guess dates,
            employers or numbers.
          </p>
          <StatusLine
            className="mt-3 font-medium text-slate-800 dark:text-slate-200"
            message={
              count === 0
                ? "Nothing left to check."
                : `${count} ${count === 1 ? "thing" : "things"} to check`
            }
          />
        </div>

        {empty && (
          <div
            role="note"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <span>
              We couldn&apos;t find any jobs, projects or schooling in your notes. Add where you
              worked or studied and roughly when.
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setStep("notes");
              }}
            >
              Back to notes
            </Button>
          </div>
        )}

        <ReviewEntry entryKey="basics" heading="Contact" fields={BASICS} />

        {showSummary && p.summary.trim() !== "" && (
          <ReviewEntry
            entryKey="summary"
            heading={SECTION_TITLES.summary}
            fields={[{ path: "summary", label: "Summary", multiline: true }]}
          />
        )}

        {p.experience.map((e, i) => (
          <ReviewEntry
            key={`experience.${String(i)}`}
            entryKey={`experience.${String(i)}`}
            heading={dash(e.role, e.company) || `Experience ${String(i + 1)}`}
            fields={[
              { path: `experience.${String(i)}.role`, label: "Role" },
              { path: `experience.${String(i)}.company`, label: "Company" },
              { path: `experience.${String(i)}.location`, label: "Location" },
              { path: `experience.${String(i)}.dates`, label: "Dates" },
            ]}
            bullets
            removable
          />
        ))}

        {p.projects.map((e, i) => (
          <ReviewEntry
            key={`projects.${String(i)}`}
            entryKey={`projects.${String(i)}`}
            heading={e.name || `Project ${String(i + 1)}`}
            fields={[
              { path: `projects.${String(i)}.name`, label: "Name" },
              { path: `projects.${String(i)}.tech`, label: "Tools" },
              { path: `projects.${String(i)}.dates`, label: "Dates" },
              { path: `projects.${String(i)}.link`, label: "Link" },
            ]}
            bullets
            removable
          />
        ))}

        {p.education.map((e, i) => (
          <ReviewEntry
            key={`education.${String(i)}`}
            entryKey={`education.${String(i)}`}
            heading={e.school || `Education ${String(i + 1)}`}
            fields={[
              { path: `education.${String(i)}.school`, label: "School" },
              { path: `education.${String(i)}.degree`, label: "Degree" },
              { path: `education.${String(i)}.location`, label: "Location" },
              { path: `education.${String(i)}.dates`, label: "Dates" },
              { path: `education.${String(i)}.details`, label: "Details" },
            ]}
            removable
          />
        ))}

        {(p.skills.length > 0 || ex.flags.some((f) => f.kind === "dropped_skill")) && (
          <ReviewEntry
            entryKey="skills"
            heading={SECTION_TITLES.skills}
            fields={p.skills.map((g, i) => ({
              path: `skills.${String(i)}.items`,
              label: g.category.trim() || "Skills",
            }))}
          />
        )}

        {(p.certifications.length > 0 ||
          ex.flags.some((f) => f.path.startsWith("certifications"))) && (
          <ReviewEntry
            entryKey="certifications"
            heading={SECTION_TITLES.certifications}
            fields={p.certifications.map((_, i) => ({
              path: `certifications.${String(i)}`,
              label: `Item ${String(i + 1)}`,
            }))}
          />
        )}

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
                setStep(back);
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
