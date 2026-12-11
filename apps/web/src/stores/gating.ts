import type { Step, Track } from "./wizard.ts";
import { TRACK_STEPS } from "./wizard.ts";

export const MIN_RESUME_CHARS = 50;
export const MIN_JOB_CHARS = 30;
export const MIN_KEY_CHARS = 8;
export const MIN_NOTES_CHARS = 50;

export interface BuildGateInput {
  notes: string;
  jobText: string;
  hasExtraction: boolean;
  hasBuildResume: boolean;
}

export interface GateInput {
  resumeText: string;
  jobText: string;
  apiKey: string;
  hasAnalysis: boolean;
  hasGeneration: boolean;
  build?: BuildGateInput;
}

const EMPTY_BUILD: BuildGateInput = {
  notes: "",
  jobText: "",
  hasExtraction: false,
  hasBuildResume: false,
};

function canEnterBuild(step: Step, b: BuildGateInput): boolean {
  const jobLen = b.jobText.trim().length;
  switch (step) {
    case "notes":
      return true;
    case "sections":
      return b.notes.trim().length >= MIN_NOTES_CHARS;
    case "key":
      return canEnterBuild("sections", b) && (jobLen === 0 || jobLen >= MIN_JOB_CHARS);
    case "review":
      return canEnterBuild("key", b) && b.hasExtraction;
    case "editor":
      return canEnterBuild("key", b) && b.hasBuildResume;
    default:
      return false;
  }
}

function canEnterTailor(step: Step, g: GateInput): boolean {
  switch (step) {
    case "resume":
      return true;
    case "job":
      return g.resumeText.trim().length >= MIN_RESUME_CHARS;
    case "key":
      return canEnterTailor("job", g) && g.jobText.trim().length >= MIN_JOB_CHARS;
    case "interview":
      return canEnterTailor("key", g) && g.hasAnalysis;
    case "editor":
      return canEnterTailor("interview", g) && g.hasGeneration;
    default:
      return false;
  }
}

/** Whether the user may be on `step` given what they have supplied so far. */
export function canEnter(step: Step, g: GateInput, track: Track = "tailor"): boolean {
  if (!TRACK_STEPS[track].includes(step)) return false;
  return track === "build" ? canEnterBuild(step, g.build ?? EMPTY_BUILD) : canEnterTailor(step, g);
}

/** Why a step is locked, in plain words. */
export function lockedReason(step: Step, track: Track = "tailor"): string {
  if (track === "build") {
    switch (step) {
      case "sections":
        return "Add your notes first";
      case "key":
        return "Paste the full job posting, or clear that box";
      case "review":
        return "Read your notes first";
      case "editor":
        return "Draft your resume first";
      default:
        return "";
    }
  }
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

export function stepIndex(step: Step, track: Track = "tailor"): number {
  return TRACK_STEPS[track].indexOf(step);
}

export function nextStep(step: Step, track: Track = "tailor"): Step | null {
  const i = stepIndex(step, track);
  return i < 0 ? null : (TRACK_STEPS[track][i + 1] ?? null);
}

export function prevStep(step: Step, track: Track = "tailor"): Step | null {
  const i = stepIndex(step, track);
  return i <= 0 ? null : (TRACK_STEPS[track][i - 1] ?? null);
}

/** Nearest earlier step the user may be on (skips locked ones), or null. */
export function prevAllowedStep(
  step: Step,
  track: Track,
  allowed: (s: Step) => boolean,
): Step | null {
  const steps = TRACK_STEPS[track];
  for (let i = stepIndex(step, track) - 1; i >= 0; i--) {
    const s = steps[i];
    if (s && allowed(s)) return s;
  }
  return null;
}
