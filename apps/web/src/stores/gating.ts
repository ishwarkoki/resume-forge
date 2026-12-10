import type { Step } from "./wizard.ts";
import { STEPS } from "./wizard.ts";

export const MIN_RESUME_CHARS = 50;
export const MIN_JOB_CHARS = 30;
export const MIN_KEY_CHARS = 8;

export interface GateInput {
  resumeText: string;
  jobText: string;
  apiKey: string;
  hasAnalysis: boolean;
  hasGeneration: boolean;
}

/** Whether the user may be on `step` given what they have supplied so far. */
export function canEnter(step: Step, g: GateInput): boolean {
  switch (step) {
    case "resume":
      return true;
    case "job":
      return g.resumeText.trim().length >= MIN_RESUME_CHARS;
    case "key":
      return canEnter("job", g) && g.jobText.trim().length >= MIN_JOB_CHARS;
    case "interview":
      return canEnter("key", g) && g.hasAnalysis;
    case "editor":
      return canEnter("interview", g) && g.hasGeneration;
  }
}

/** Why a step is locked, in plain words. */
export function lockedReason(step: Step): string {
  switch (step) {
    case "job":
      return "Add your resume first";
    case "key":
      return "Add the job description first";
    case "interview":
      return "Run the analysis first";
    case "editor":
      return "Generate your documents first";
    default:
      return "";
  }
}

export function stepIndex(step: Step): number {
  return STEPS.indexOf(step);
}

export function nextStep(step: Step): Step | null {
  return STEPS[stepIndex(step) + 1] ?? null;
}

export function prevStep(step: Step): Step | null {
  return STEPS[stepIndex(step) - 1] ?? null;
}
