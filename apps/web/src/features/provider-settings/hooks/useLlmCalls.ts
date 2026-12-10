import { useMutation } from "@tanstack/react-query";
import {
  ANALYZE_SYSTEM,
  AnalysisSchema,
  completeJson,
  generateSystem,
  GenerationSchema,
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
    mutationFn: () => {
      const { resumeText, jobText } = useWizard.getState();
      return completeJson(getCfg(), {
        schema: AnalysisSchema,
        system: ANALYZE_SYSTEM,
        user: buildAnalyzeUser(resumeText, jobText),
      });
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
      const { analysis, jobText, answers, freedom } = useWizard.getState();
      if (!analysis) return Promise.reject(new Error("Run the analysis first."));
      return completeJson(getCfg(), {
        schema: GenerationSchema,
        system: generateSystem(freedom),
        user: buildGenerateUser(analysis, jobText, answers, freedom),
      });
    },
    onSuccess: (generation) => {
      const w = useWizard.getState();
      const letter = generation.cover_letter.date.trim()
        ? generation.cover_letter
        : { ...generation.cover_letter, date: todayLong() };
      w.setGeneration({ ...generation, cover_letter: letter }, w.analysis?.job ?? null);
      w.setStep("editor");
    },
  });
}
