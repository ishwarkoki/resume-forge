import { canEnter, MIN_KEY_CHARS, type GateInput } from "@/stores/gating.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard, STEPS, type Step } from "@/stores/wizard.ts";

export function useGate(): { input: GateInput; allowed: (s: Step) => boolean; furthest: Step } {
  const resumeText = useWizard((s) => s.resumeText);
  const jobText = useWizard((s) => s.jobText);
  const hasAnalysis = useWizard((s) => s.analysis !== null);
  const hasGeneration = useWizard((s) => s.resume !== null && s.coverLetter !== null);
  const apiKey = useSettings((s) => s.apiKey);
  const input: GateInput = { resumeText, jobText, apiKey, hasAnalysis, hasGeneration };
  const allowed = (s: Step): boolean => canEnter(s, input);
  const furthest = [...STEPS].reverse().find(allowed) ?? "resume";
  return { input, allowed, furthest };
}

export const keyReady = (apiKey: string): boolean => apiKey.trim().length >= MIN_KEY_CHARS;
