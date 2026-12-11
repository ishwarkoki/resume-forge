import { describe, expect, it } from "vitest";
import {
  canEnter,
  lockedReason,
  nextStep,
  prevAllowedStep,
  prevStep,
  stepIndex,
  type BuildGateInput,
  type GateInput,
} from "./gating.ts";

const base: GateInput = {
  resumeText: "",
  jobText: "",
  apiKey: "",
  hasAnalysis: false,
  hasGeneration: false,
};
const resume = "x".repeat(60);
const job = "y".repeat(40);

describe("canEnter", () => {
  it("only allows the resume step initially", () => {
    expect(canEnter("resume", base)).toBe(true);
    expect(canEnter("job", base)).toBe(false);
    expect(canEnter("editor", base)).toBe(false);
  });
  it("unlocks steps progressively", () => {
    const a = { ...base, resumeText: resume };
    expect(canEnter("job", a)).toBe(true);
    expect(canEnter("key", a)).toBe(false);
    const b = { ...a, jobText: job };
    expect(canEnter("key", b)).toBe(true);
    expect(canEnter("interview", b)).toBe(false);
    const c = { ...b, hasAnalysis: true };
    expect(canEnter("interview", c)).toBe(true);
    expect(canEnter("editor", c)).toBe(false);
    expect(canEnter("editor", { ...c, hasGeneration: true })).toBe(true);
  });
  it("re-locks later steps when an earlier input is cleared", () => {
    const full = {
      ...base,
      resumeText: resume,
      jobText: job,
      hasAnalysis: true,
      hasGeneration: true,
    };
    expect(canEnter("editor", { ...full, resumeText: "" })).toBe(false);
  });
});

describe("step navigation", () => {
  it("walks forward and back", () => {
    expect(nextStep("resume")).toBe("job");
    expect(nextStep("editor")).toBeNull();
    expect(prevStep("job")).toBe("resume");
    expect(prevStep("resume")).toBeNull();
  });
});

describe("build track gating", () => {
  const b: BuildGateInput = { notes: "", jobText: "", hasExtraction: false, hasBuildResume: false };
  const g = (build: Partial<BuildGateInput>): GateInput => ({
    ...base,
    build: { ...b, ...build },
  });
  const notes = "n".repeat(60);

  it("only allows notes initially, with or without build input", () => {
    expect(canEnter("notes", g({}), "build")).toBe(true);
    expect(canEnter("sections", g({}), "build")).toBe(false);
    expect(canEnter("sections", base, "build")).toBe(false);
  });
  it("unlocks sections and key from notes, review from an extraction", () => {
    expect(canEnter("sections", g({ notes }), "build")).toBe(true);
    expect(canEnter("key", g({ notes }), "build")).toBe(true);
    expect(canEnter("review", g({ notes }), "build")).toBe(false);
    expect(canEnter("review", g({ notes, hasExtraction: true }), "build")).toBe(true);
  });
  it("accepts an empty job posting but not a 1-29 char one", () => {
    expect(canEnter("key", g({ notes, jobText: "   " }), "build")).toBe(true);
    expect(canEnter("key", g({ notes, jobText: "short" }), "build")).toBe(false);
    expect(canEnter("key", g({ notes, jobText: "j".repeat(30) }), "build")).toBe(true);
    expect(canEnter("review", g({ notes, jobText: "short", hasExtraction: true }), "build")).toBe(
      false,
    );
  });
  it("opens the editor without review once a built resume exists", () => {
    expect(canEnter("editor", g({ notes }), "build")).toBe(false);
    expect(canEnter("editor", g({ notes, hasBuildResume: true }), "build")).toBe(true);
    expect(canEnter("editor", g({ hasBuildResume: true }), "build")).toBe(false);
  });
  it("denies tailor-only steps in build and build-only steps in tailor", () => {
    const full = { ...g({ notes, hasExtraction: true, hasBuildResume: true }), resumeText: resume };
    expect(canEnter("resume", full, "build")).toBe(false);
    expect(canEnter("job", full, "build")).toBe(false);
    expect(canEnter("interview", full, "build")).toBe(false);
    expect(canEnter("notes", full)).toBe(false);
    expect(canEnter("sections", full, "tailor")).toBe(false);
    expect(canEnter("review", full, "tailor")).toBe(false);
  });
  it("has track-specific locked reasons and navigation", () => {
    expect(lockedReason("sections", "build")).toBe("Add your notes first");
    expect(lockedReason("key", "build")).toBe("Paste the full job posting, or clear that box");
    expect(lockedReason("review", "build")).toBe("Read your notes first");
    expect(lockedReason("editor", "build")).toBe("Draft your resume first");
    expect(lockedReason("editor")).toBe("Generate your documents first");
    expect(stepIndex("review", "build")).toBe(3);
    expect(stepIndex("review")).toBe(-1);
    expect(nextStep("notes", "build")).toBe("sections");
    expect(nextStep("editor", "build")).toBeNull();
    expect(prevStep("sections", "build")).toBe("notes");
    expect(prevStep("notes", "build")).toBeNull();
  });
  it("finds the nearest earlier allowed step", () => {
    const allowed = (s: string): boolean => s === "notes" || s === "key";
    expect(prevAllowedStep("editor", "build", allowed)).toBe("key");
    expect(prevAllowedStep("key", "build", allowed)).toBe("notes");
    expect(prevAllowedStep("notes", "build", allowed)).toBeNull();
  });
});
