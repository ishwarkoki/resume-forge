import { describe, expect, it } from "vitest";
import { ResumeSchema } from "../schema/resume.ts";
import { containsKeyword } from "../keywords/match.ts";
import { scoreResume } from "./score.ts";

const resume = ResumeSchema.parse({
  basics: { name: "Jane" },
  skills: [{ category: "Languages", items: ["Python", "JavaScript", "C++"] }],
  experience: [{ role: "Engineer", bullets: ["Built Airflow DAGs"] }],
});

describe("containsKeyword", () => {
  it("matches whole tokens only", () => {
    expect(containsKeyword("i know javascript", "java")).toBe(false);
    expect(containsKeyword("i know java.", "java")).toBe(true);
  });
  it("handles symbols in keywords", () => {
    expect(containsKeyword("skills: c++, go", "c++")).toBe(true);
  });
  it("ignores empty keywords", () => {
    expect(containsKeyword("anything", " ")).toBe(false);
  });
});

describe("scoreResume", () => {
  it("weights must-haves 3x and lists missing keywords", () => {
    const r = scoreResume(resume, {
      must_have: ["Python", "Apache Spark"],
      nice_to_have: ["Airflow"],
    });
    expect(r.score).toBe(Math.round((100 * (3 + 1)) / (3 + 3 + 1)));
    expect(r.missing).toEqual(["Apache Spark"]);
  });
  it("returns 0 with no keywords", () => {
    expect(scoreResume(resume, { must_have: [], nice_to_have: [] }).score).toBe(0);
  });
});
