import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addAnswerBullets,
  buildPolishMaterial,
  collectPolishTargets,
  completeJson,
  finishPolish,
  manualResume,
  PolishResponseSchema,
  polishPrompt,
  type PolishOutcome,
} from "@resume-forge/core";
import { todayLong } from "@/features/interview/prompts.ts";
import { getCfg } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";

export interface PolishResult {
  outcome: PolishOutcome;
  /** Whether a summary was asked for (the Summary section is visible). */
  wantedSummary: boolean;
}

/** The toast after drafting: honest about how many lines the AI was not allowed to change. */
export function polishToast(out: PolishOutcome, wantedSummary: boolean): string {
  const extra =
    wantedSummary && out.summary === "none"
      ? " Write a summary, or double-click it in the preview to improve it."
      : "";
  if (out.drafted === 0 && out.kept === 0) return `Your resume is ready to edit.${extra}`;
  if (out.drafted === 0) {
    return `We kept your own wording: the AI's version added things your notes don't say.${extra}`;
  }
  const lines = `${out.drafted} ${out.drafted === 1 ? "line" : "lines"}`;
  if (out.kept === 0) return `Drafted ${lines} from your notes.${extra}`;
  return `Drafted ${lines}. ${out.kept} kept in your words because the AI added things your notes don't say.${extra}`;
}

/** Hands a blank resume (only literally found contact details) to the editor: no AI involved. */
export function writeItMyself(): void {
  const { notes, order, hidden } = useBuild.getState();
  const w = useWizard.getState();
  w.loadBuiltResume({
    resume: manualResume(notes),
    coverLetter: null,
    job: null,
    order: [...order],
    hidden: [...hidden],
  });
  w.setStep("editor");
}

/** Polishes the reviewed lines with one call, checks every line, and opens the editor. */
export function usePolish() {
  return useMutation<PolishResult>({
    mutationFn: async () => {
      const b = useBuild.getState();
      const ex = b.extraction;
      if (!ex) throw new Error("Read your notes first.");
      const profile = addAnswerBullets(ex.profile, ex.questions, b.answers);
      const wantedSummary = !b.hidden.includes("summary");
      const targets = collectPolishTargets(profile, { summary: wantedSummary, removed: b.removed });
      const jobText = ex.job ? b.jobText.trim() : "";
      const material = buildPolishMaterial({
        notes: b.notes,
        profile,
        questions: ex.questions,
        keywordQuestions: ex.keywordQuestions,
        answers: b.answers,
        skippedKeywords: b.skippedKeywords,
      });
      const skipped = new Set(b.skippedKeywords.map((k) => k.toLowerCase()));
      const answers = [...ex.questions, ...ex.keywordQuestions].flatMap((q) => {
        const answer = (b.answers[q.id] ?? "").trim();
        const kws = "keywords" in q ? q.keywords : [];
        if (!answer) return [];
        if (kws.length > 0 && kws.every((k) => skipped.has(k.toLowerCase()))) return [];
        return [{ question: q.q, answer }];
      });
      const response =
        targets.length === 0 && !wantedSummary
          ? null
          : await completeJson(getCfg(), {
              schema: PolishResponseSchema,
              ...polishPrompt({
                targets,
                profile,
                notes: b.notes,
                answers,
                job: ex.job,
                jobText,
                skippedKeywords: b.skippedKeywords,
                summary: wantedSummary,
              }),
            });
      const outcome = finishPolish({
        profile,
        targets,
        response,
        material,
        job: ex.job,
        jobText,
        removed: b.removed,
        skippedKeywords: b.skippedKeywords,
      });
      return { outcome, wantedSummary };
    },
    onSuccess: ({ outcome, wantedSummary }) => {
      const b = useBuild.getState();
      const w = useWizard.getState();
      const letter =
        outcome.coverLetter && !outcome.coverLetter.date.trim()
          ? { ...outcome.coverLetter, date: todayLong() }
          : outcome.coverLetter;
      w.loadBuiltResume({
        resume: outcome.resume,
        coverLetter: letter,
        job: b.extraction?.job ?? null,
        order: [...b.order],
        hidden: [...b.hidden],
      });
      w.setStep("editor");
      toast.success(polishToast(outcome, wantedSummary));
    },
  });
}
