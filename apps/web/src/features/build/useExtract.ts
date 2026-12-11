import { useMutation } from "@tanstack/react-query";
import {
  completeJson,
  extractNotesPrompt,
  finishExtraction,
  NotesExtractionSchema,
  type BuildExtraction,
} from "@resume-forge/core";
import { getCfg } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";

/**
 * Reads the user's notes (and the optional job posting) into a verified, reviewable extraction.
 * Every check lives in core: this hook only makes the call and stores the result.
 */
export function useExtract() {
  return useMutation<BuildExtraction>({
    mutationFn: async () => {
      const { notes, jobText } = useBuild.getState();
      const job = jobText.trim();
      const raw = await completeJson(getCfg(), {
        schema: NotesExtractionSchema,
        ...extractNotesPrompt(notes, job || undefined),
      });
      return finishExtraction(raw, notes, job);
    },
    onSuccess: (extraction) => {
      useBuild.getState().setExtraction(extraction);
      useWizard.getState().setStep("review");
    },
  });
}
