import { describe, expect, it } from "vitest";
import { AnalysisSchema, QuestionSchema, ResumeSchema } from "../schema/resume.ts";
import {
  buildInterview,
  finalizeAnalysis,
  interviewNoteFor,
  interviewProgress,
  planKeywordQuestions,
  resumeIsBlank,
  uncoveredMustHaves,
} from "./questions.ts";

const profile = ResumeSchema.parse({
  skills: [{ category: "Languages", items: ["Python", "SQL"] }],
  experience: [{ role: "Data Engineer", company: "Acme", bullets: ["Built ETL in Python"] }],
});

describe("planKeywordQuestions", () => {
  it("asks about every uncovered keyword, must-haves first, never the covered ones", () => {
    const qs = planKeywordQuestions(profile, {
      must_have: ["Python", "Spark", "Kafka"],
      nice_to_have: ["Rust"],
    });
    const asked = qs.flatMap((q) => q.keywords);
    expect(asked).toEqual(expect.arrayContaining(["Spark", "Kafka", "Rust"]));
    expect(asked).not.toContain("Python");
    expect(asked.indexOf("Rust")).toBeGreaterThan(asked.indexOf("Spark"));
  });

  it("groups related keywords into one question", () => {
    const qs = planKeywordQuestions(profile, {
      must_have: ["AWS", "Azure", "GCP", "Rust"],
      nice_to_have: [],
    });
    expect(qs).toHaveLength(2);
    expect(qs[0]?.keywords).toEqual(["AWS", "Azure", "GCP"]);
  });

  it("caps the question count and folds leftovers into the last one", () => {
    const must = Array.from({ length: 14 }, (_, i) => `Tool${i}`);
    const qs = planKeywordQuestions(profile, { must_have: must, nice_to_have: [] });
    expect(qs).toHaveLength(8);
    expect(qs.flatMap((q) => q.keywords).sort()).toEqual([...must].sort());
    expect(new Set(qs.map((q) => q.id)).size).toBe(8);
  });

  it("asks nothing when the resume already covers everything (via aliases)", () => {
    expect(
      planKeywordQuestions(profile, { must_have: ["python", "SQL"], nice_to_have: [] }),
    ).toEqual([]);
  });
});

describe("buildInterview", () => {
  it("keeps at most two general model questions, with unique ids, and drops keyword repeats", () => {
    const model = [
      { id: "", q: "Have you used Spark in production?", why: "", keywords: [] },
      { id: "", q: "How big were your pipelines?", why: "", keywords: [] },
      { id: "", q: "What is your phone number?", why: "", keywords: [] },
      { id: "", q: "Any other metrics?", why: "", keywords: [] },
    ].map((q) => QuestionSchema.parse(q));
    const qs = buildInterview(profile, { must_have: ["Spark"], nice_to_have: [] }, model);
    expect(qs.map((q) => q.id)).toEqual(["kw-1", "q1", "q2"]);
    expect(qs.some((q) => q.q.includes("production"))).toBe(false);
  });
});

describe("interviewProgress", () => {
  const qs = planKeywordQuestions(profile, {
    must_have: ["AWS", "Azure", "Spark"],
    nice_to_have: [],
  });
  it("counts keywords left until answered or skipped", () => {
    expect(interviewProgress(qs, {}, []).left).toBe(3);
    expect(interviewProgress(qs, { "kw-1": "Used both at Acme" }, []).left).toBe(1);
    expect(interviewProgress(qs, {}, ["aws", "Azure", "Spark"]).left).toBe(0);
    expect(interviewProgress(qs, { "kw-1": "  " }, ["Spark"]).leftKeywords).toEqual([
      "AWS",
      "Azure",
    ]);
  });
  it("finds the answer for a keyword", () => {
    expect(interviewNoteFor(qs, { "kw-2": "Spark at Acme" }, "spark")).toBe("Spark at Acme");
    expect(interviewNoteFor(qs, {}, "Spark")).toBe("");
  });
});

describe("uncoveredMustHaves", () => {
  it("lists only missing must-haves", () => {
    expect(
      uncoveredMustHaves(profile, { must_have: ["Python", "Spark"], nice_to_have: ["Rust"] }),
    ).toEqual(["Spark"]);
  });
});

describe("finalizeAnalysis / resumeIsBlank", () => {
  it("replaces the model's gaps and questions with matcher-derived ones", () => {
    const a = AnalysisSchema.parse({
      profile,
      job: { must_have: ["Python", "Spark"], nice_to_have: ["Airflow"] },
      gaps: ["Whatever the model said"],
      questions: [{ id: "q1", q: "Have you used Spark?" }],
    });
    const out = finalizeAnalysis(a);
    expect(out.gaps).toEqual(["Spark"]);
    expect(out.questions.flatMap((q) => q.keywords)).toEqual(["Spark", "Airflow"]);
  });
  it("detects a blank generated resume", () => {
    expect(resumeIsBlank(ResumeSchema.parse({}))).toBe(true);
    expect(resumeIsBlank(profile)).toBe(false);
  });
});
