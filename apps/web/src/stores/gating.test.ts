import { describe, expect, it } from "vitest";
import { canEnter, nextStep, prevStep, type GateInput } from "./gating.ts";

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
