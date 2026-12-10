import { useMutation } from "@tanstack/react-query";
import {
  ANALYZE_SYSTEM,
  AnalysisSchema,
  completeJson,
  finalizeAnalysis,
  generateSystem,
  GenerationSchema,
  resumeIsBlank,
  type Analysis,
  type Generation,
  type LlmConfig,
} from "@resume-forge/core";
import { buildAnalyzeUser, buildGenerateUser, todayLong } from "@/features/interview/prompts.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";

export function getCfg(): LlmConfig {
  const { provider, apiKey, model } = useSettings.getState();
  return { provider, apiKey: apiKey.trim(), model: model.trim() || undefined };
}

export function useAnalyze() {
  return useMutation<Analysis>({
    mutationFn: async () => {
      const { resumeText, jobText } = useWizard.getState();
      const analysis = await completeJson(getCfg(), {
        schema: AnalysisSchema,
        system: ANALYZE_SYSTEM,
        user: buildAnalyzeUser(resumeText, jobText),
      });
      // Questions and gaps come from our own keyword matcher, so none can be forgotten.
      return finalizeAnalysis(analysis);
    },
    onSuccess: (analysis) => {
      const w = useWizard.getState();
      w.setAnalysis(analysis);
      w.setStep("interview");
    },
  });
}

export function useGenerate() {
  return useMutation<Generation>({
    mutationFn: () => {
      const { analysis, jobText, answers, freedom, skippedKeywords } = useWizard.getState();
      if (!analysis) return Promise.reject(new Error("Run the analysis first."));
      return completeJson(getCfg(), {
        schema: GenerationSchema,
        system: generateSystem(freedom),
        user: buildGenerateUser(analysis, jobText, answers, freedom, skippedKeywords),
      });
    },
    onSuccess: (generation) => {
      const w = useWizard.getState();
      // The model sometimes returns an empty resume (the schema fills every field with defaults):
      // the faithfully parsed original is a truthful fallback, and the editor can improve it.
      const resume =
        resumeIsBlank(generation.resume) && w.analysis ? w.analysis.profile : generation.resume;
      const letter = generation.cover_letter.date.trim()
        ? generation.cover_letter
        : { ...generation.cover_letter, date: todayLong() };
      w.setGeneration({ ...generation, resume, cover_letter: letter }, w.analysis?.job ?? null);
      w.setStep("editor");
    },
  });
}
