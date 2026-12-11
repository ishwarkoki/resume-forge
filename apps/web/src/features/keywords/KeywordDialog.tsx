import {
  applyKeywordDraft,
  containsKeyword,
  draftBlockedReason,
  findEvidence,
  guessPlacement,
  interviewNoteFor,
  jobContext,
  listPlacements,
  type DraftTarget,
  type EvidenceItem,
  type Resume,
  type SuggestedProject,
} from "@resume-forge/core";
import { Check, FlaskConical, Loader2, Sparkles, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { keyReady } from "@/app/useGate.ts";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { diffWords } from "@/features/tighten/diff.ts";
import { Words } from "@/features/tighten/Words.tsx";
import { useEditorSource } from "@/stores/editorSource.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { useKeywordDraft, type KeywordDraftOutcome } from "./useKeywordDraft.ts";

export interface KeywordTarget {
  keyword: string;
  tier: "must" | "nice";
}

export type Resolution = "added" | "skipped" | "later";

const SKILLS_ONLY = "skills";

const SOURCE_LABEL: Record<EvidenceItem["source"], string> = {
  resume: "In your resume",
  profile: "In the resume you uploaded",
  original: "In the resume text you pasted",
};

const NOTES_LABEL: Record<EvidenceItem["source"], string> = {
  resume: "In your resume",
  profile: "In what we read from your notes",
  original: "In your notes",
};

/** Writes a new resume into the store and offers a one-click undo. */
function commit(before: Resume, after: Resume, message: string): void {
  useWizard.getState().replaceResume(after);
  toast.success(message, {
    action: {
      label: "Undo",
      onClick: () => {
        useWizard.getState().replaceResume(before);
      },
    },
  });
}

export function KeywordDialog({
  target,
  position,
  onResolved,
  onClose,
  onCloseAutoFocus,
}: {
  target: KeywordTarget | null;
  /** Called as the dialog closes so the caller can put focus back where the user was. */
  onCloseAutoFocus?: () => void;
  /** "2 of 5" when walking through every missing keyword. */
  position?: { index: number; total: number } | undefined;
  onResolved: (kind: Resolution) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {target && (
        <DialogContent
          className="max-h-[92vh] max-w-lg overflow-y-auto"
          data-testid="keyword-dialog"
          onCloseAutoFocus={(e) => {
            if (onCloseAutoFocus) {
              e.preventDefault();
              onCloseAutoFocus();
            }
          }}
        >
          <KeywordPanel
            key={target.keyword}
            target={target}
            position={position}
            onResolved={onResolved}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function KeywordPanel({
  target,
  position,
  onResolved,
}: {
  target: KeywordTarget;
  position?: { index: number; total: number } | undefined;
  onResolved: (kind: Resolution) => void;
}) {
  const { keyword, tier } = target;
  const uid = useId();
  const resume = useWizard((s) => s.resume);
  // Where the user's own words live: the notes for a built resume, the uploaded resume otherwise.
  const source = useEditorSource();
  const labels = useWizard((s) => s.origin) === "build" ? NOTES_LABEL : SOURCE_LABEL;
  const { jobText, answers, questions } = source;
  const suggested = useWizard((s) => s.suggestedProjects);
  const apiKey = useSettings((s) => s.apiKey);
  const ready = keyReady(apiKey);
  const draft = useKeywordDraft();

  const evidence = useMemo(
    () =>
      resume
        ? findEvidence(keyword, resume, {
            profile: source.profile ?? undefined,
            originalText: source.originalText,
          })
        : [],
    [keyword, resume, source.profile, source.originalText],
  );
  const jd = useMemo(() => jobContext(jobText, keyword), [jobText, keyword]);
  const places = useMemo(() => (resume ? listPlacements(resume) : []), [resume]);

  const [note, setNote] = useState(() => interviewNoteFor(questions, answers, keyword));
  const [attested, setAttested] = useState(false);
  const [placeId, setPlaceId] = useState<string>(() => {
    const initial = interviewNoteFor(questions, answers, keyword);
    const guess = resume ? guessPlacement(resume, `${initial} ${keyword}`) : null;
    return guess?.id ?? SKILLS_ONLY;
  });
  const [view, setView] = useState<"form" | "preview" | "skipped">("form");
  const [proposal, setProposal] = useState<Extract<KeywordDraftOutcome, { ok: true }> | null>(null);
  const [lastMode, setLastMode] = useState<"evidence" | "note">("note");
  const [discarded, setDiscarded] = useState<string | null>(null);

  const idea = useMemo(
    () =>
      suggested.find(
        (p) => containsKeyword(`${p.skill} ${p.tech}`, keyword) || containsKeyword(p.name, keyword),
      ),
    [suggested, keyword],
  );

  if (!resume) return null;
  const hasEvidence = evidence.length > 0;
  // With supporting evidence, typing your own account is itself the attestation.
  const confirmed = attested || hasEvidence;
  const noteBlocked = draftBlockedReason({ mode: "note", evidence, note, attested: confirmed });
  const skillsOnly = placeId === SKILLS_ONLY;

  const run = (mode: "evidence" | "note"): void => {
    setDiscarded(null);
    setLastMode(mode);
    draft.mutate(
      { mode, keyword, evidence, note, attested: confirmed, placementId: placeId },
      {
        onSuccess: (outcome) => {
          if (outcome.ok) {
            setProposal(outcome);
            setView("preview");
          } else {
            setDiscarded(outcome.reason);
          }
        },
      },
    );
  };

  const apply = (t: DraftTarget, text: string, message: string): void => {
    const current = useWizard.getState().resume;
    if (!current) return;
    const next = applyKeywordDraft(current, t, text, keyword);
    if (!next) {
      toast.error("That part of the resume has changed. Nothing was added.");
      onResolved("later");
      return;
    }
    commit(current, next, message);
    onResolved("added");
  };

  const accept = (): void => {
    if (proposal) apply(proposal.target, proposal.text, `Added "${keyword}" to your resume.`);
  };

  const addToSkills = (): void => {
    apply({ kind: "add_skill" }, "", `Added "${keyword}" to your skills.`);
  };

  const skip = (): void => {
    useWizard.getState().setKeywordSkipped(keyword, true);
    if (position) {
      onResolved("skipped");
    } else {
      setView("skipped");
    }
  };

  const unsure = draft.isPending;

  return (
    <div className="space-y-4" data-testid="keyword-panel">
      <div>
        {position && (
          <p
            className="text-xs font-medium text-slate-500 dark:text-slate-400"
            data-testid="kw-position"
          >
            Keyword {position.index} of {position.total}
          </p>
        )}
        <DialogTitle>Cover &ldquo;{keyword}&rdquo;</DialogTitle>
        <DialogDescription>
          {tier === "must" ? "Required" : "Nice to have"} in the job post. Add it only if it is true
          for you.
        </DialogDescription>
      </div>

      {view === "skipped" && (
        <div className="space-y-3" data-testid="kw-skipped" role="status">
          <p className="text-sm">
            Marked as an honest gap. It stays red on your coverage list and nothing is added to your
            resume.
          </p>
          {idea && <ProjectIdea project={idea} />}
          <Button
            size="sm"
            onClick={() => {
              onResolved("skipped");
            }}
          >
            Done
          </Button>
        </div>
      )}

      {view === "preview" && proposal && (
        <PreviewBlock
          proposal={proposal}
          onAccept={accept}
          onReject={() => {
            setProposal(null);
            setView("form");
          }}
          onRetry={() => {
            setView("form");
            run(lastMode);
          }}
        />
      )}

      {view === "form" && (
        <>
          {jd && (
            <p
              className="rounded-md bg-slate-100 p-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              data-testid="kw-jd-context"
            >
              <span className="font-semibold">In the job post: </span>
              {jd}
            </p>
          )}

          <section
            aria-label="Evidence in your resume"
            data-testid="kw-evidence"
            className="space-y-1"
          >
            {hasEvidence ? (
              <>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  What your own material already says
                </p>
                <ul className="space-y-1">
                  {evidence.map((e) => (
                    <li
                      key={e.text}
                      className="rounded-md border border-slate-200 p-2 text-xs dark:border-slate-700"
                    >
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {labels[e.source]}
                      </span>
                      {e.text}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p
                className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                data-testid="kw-no-evidence"
              >
                Nothing in your resume or profile mentions {keyword} or anything close to it, so AI
                will not draft it for you: that would be inventing experience. If you really have
                it, say so below and describe what you did. If not, mark it as a gap.
              </p>
            )}
          </section>

          <div>
            <Label htmlFor={`${uid}-note`}>What did you actually do with {keyword}?</Label>
            <Textarea
              id={`${uid}-note`}
              rows={3}
              className="mt-1"
              value={note}
              placeholder="Where, for what, how big, what came out. Your own words are fine."
              onChange={(e) => {
                setNote(e.target.value);
              }}
            />
          </div>

          {!hasEvidence && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--color-accent-600)]"
                checked={attested}
                onChange={(e) => {
                  setAttested(e.target.checked);
                }}
              />
              <span>I have real experience with {keyword}</span>
            </label>
          )}

          <div>
            <Label htmlFor={`${uid}-where`}>Where did you do this?</Label>
            <select
              id={`${uid}-where`}
              value={placeId}
              onChange={(e) => {
                setPlaceId(e.target.value);
              }}
              className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-800 dark:bg-slate-950"
            >
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  New bullet under {p.label}
                </option>
              ))}
              <option value={SKILLS_ONLY}>Only list it under Skills</option>
            </select>
          </div>

          {!ready && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Add your AI key in step 3 to use AI drafting.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {skillsOnly ? (
              <Button size="sm" onClick={addToSkills} disabled={!hasEvidence && !attested}>
                <Check className="size-4" aria-hidden="true" />
                Add to Skills
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => {
                  run("note");
                }}
                disabled={!ready || unsure || noteBlocked !== null}
                title={noteBlocked ?? undefined}
              >
                {unsure ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                Add my input
              </Button>
            )}
            {hasEvidence && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  run("evidence");
                }}
                disabled={!ready || unsure}
              >
                Let AI draft from my resume
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={skip} disabled={unsure}>
              <X className="size-4" aria-hidden="true" />I haven&rsquo;t used this
            </Button>
            {position && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onResolved("later");
                }}
              >
                Skip for now
              </Button>
            )}
          </div>
          {!skillsOnly && !hasEvidence && noteBlocked && (
            <p className="text-xs text-slate-600 dark:text-slate-400">{noteBlocked}</p>
          )}

          <div role="status" aria-live="polite" className="space-y-1">
            {draft.isError && (
              <p className="text-xs text-red-600 dark:text-red-400">{friendlyError(draft.error)}</p>
            )}
            {discarded && (
              <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="kw-discarded">
                Draft discarded to protect your facts. {discarded} Try again, or write the line
                yourself in the resume form.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PreviewBlock({
  proposal,
  onAccept,
  onReject,
  onRetry,
}: {
  proposal: Extract<KeywordDraftOutcome, { ok: true }>;
  onAccept: () => void;
  onReject: () => void;
  onRetry: () => void;
}) {
  const diff = diffWords(proposal.original ?? "", proposal.text);
  return (
    <div className="space-y-3" data-testid="kw-preview">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{proposal.where}</p>
      <div role="status" aria-live="polite" className="space-y-1 text-sm">
        {proposal.original !== null && (
          <p className="text-slate-600 dark:text-slate-400">
            <span className="sr-only">Before: </span>
            <Words segments={diff.before} tone="removed" />
          </p>
        )}
        <p className="text-slate-900 dark:text-slate-50">
          <span className="sr-only">After: </span>
          <Words segments={diff.after} tone="added" />
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onAccept}>
          <Check className="size-4" aria-hidden="true" />
          Accept
        </Button>
        <Button size="sm" variant="secondary" onClick={onReject}>
          <X className="size-4" aria-hidden="true" />
          Reject
        </Button>
        <Button size="sm" variant="ghost" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

function ProjectIdea({ project }: { project: SuggestedProject }) {
  return (
    <div
      className="space-y-1 rounded-md border border-dashed border-slate-300 p-2 text-xs dark:border-slate-600"
      data-testid="kw-project-idea"
    >
      <p className="flex items-center gap-1 font-semibold">
        <FlaskConical className="size-3.5" aria-hidden="true" />A project to actually build (not on
        your resume)
      </p>
      <p>
        {project.name}: {project.plan}
      </p>
      <p className="text-slate-600 dark:text-slate-400">
        Build it for real first, then add it from the &ldquo;Project ideas&rdquo; card.
      </p>
    </div>
  );
}
