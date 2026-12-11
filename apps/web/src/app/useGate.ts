import { canEnter, MIN_KEY_CHARS, type GateInput } from "@/stores/gating.ts";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard, TRACK_STEPS, type Step, type Track } from "@/stores/wizard.ts";

export function useGate(): {
  input: GateInput;
  allowed: (s: Step) => boolean;
  furthest: Step;
  track: Track;
} {
  const track = useWizard((s) => s.track);
  const resumeText = useWizard((s) => s.resumeText);
  const jobText = useWizard((s) => s.jobText);
  const hasAnalysis = useWizard((s) => s.analysis !== null);
  const hasEditorResume = useWizard((s) => s.resume !== null && s.coverLetter !== null);
  const origin = useWizard((s) => s.origin);
  const apiKey = useSettings((s) => s.apiKey);
  const notes = useBuild((s) => s.notes);
  const buildJobText = useBuild((s) => s.jobText);
  const hasExtraction = useBuild((s) => s.extraction !== null);
  const input: GateInput = {
    resumeText,
    jobText,
    apiKey,
    hasAnalysis,
    hasGeneration: hasEditorResume && origin !== "build",
    build: {
      notes,
      jobText: buildJobText,
      hasExtraction,
      hasBuildResume: hasEditorResume && origin === "build",
    },
  };
  const allowed = (s: Step): boolean => canEnter(s, input, track);
  const furthest =
    [...TRACK_STEPS[track]].reverse().find(allowed) ?? TRACK_STEPS[track][0] ?? "resume";
  return { input, allowed, furthest, track };
}

export const keyReady = (apiKey: string): boolean => apiKey.trim().length >= MIN_KEY_CHARS;
