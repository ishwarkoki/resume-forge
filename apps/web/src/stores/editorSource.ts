import type { Question, Resume } from "@resume-forge/core";
import { useMemo } from "react";
import { useBuild } from "./build.ts";
import { useWizard } from "./wizard.ts";

/** Where the editor's keyword tools find the user's own words. */
export interface EditorSource {
  profile: Resume | null;
  originalText: string;
  jobText: string;
  questions: Question[];
  answers: Record<string, string>;
}

export function useEditorSource(): EditorSource {
  const origin = useWizard((s) => s.origin);
  const analysis = useWizard((s) => s.analysis);
  const resumeText = useWizard((s) => s.resumeText);
  const wizardJobText = useWizard((s) => s.jobText);
  const wizardAnswers = useWizard((s) => s.answers);
  const extraction = useBuild((s) => s.extraction);
  const notes = useBuild((s) => s.notes);
  const buildJobText = useBuild((s) => s.jobText);
  const buildAnswers = useBuild((s) => s.answers);
  return useMemo(
    () =>
      origin === "build"
        ? {
            profile: extraction?.profile ?? null,
            originalText: notes,
            jobText: buildJobText,
            questions: extraction?.keywordQuestions ?? [],
            answers: buildAnswers,
          }
        : {
            profile: analysis?.profile ?? null,
            originalText: resumeText,
            jobText: wizardJobText,
            questions: analysis?.questions ?? [],
            answers: wizardAnswers,
          },
    [
      origin,
      extraction,
      notes,
      buildJobText,
      buildAnswers,
      analysis,
      resumeText,
      wizardJobText,
      wizardAnswers,
    ],
  );
}
