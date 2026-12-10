import { AnalysisSchema } from "@resume-forge/core";
import { describe, expect, it } from "vitest";
import { sampleJob, sampleResume } from "@/test/fixtures.ts";
import {
  answeredQuestions,
  buildAnalyzeUser,
  buildGenerateUser,
  keywordAnswers,
} from "./prompts.ts";

const analysis = AnalysisSchema.parse({
  profile: sampleResume,
  job: sampleJob,
  gaps: ["Spark"],
  questions: [
    { id: "q1", q: "Have you used Spark?", why: "must have" },
    { id: "q2", q: "Team size?", why: "" },
  ],
});

describe("prompt builders", () => {
  it("includes both resume and job in the analyze prompt", () => {
    const u = buildAnalyzeUser("  my resume ", " the job ");
    expect(u).toContain("RESUME:\nmy resume");
    expect(u).toContain("JOB DESCRIPTION:\nthe job");
  });
  it("only forwards answered questions", () => {
    expect(answeredQuestions(analysis, { q1: " Yes, twice ", q2: "  " })).toEqual([
      { question: "Have you used Spark?", answer: "Yes, twice" },
    ]);
  });
  it("embeds the freedom level and honesty reminder", () => {
    const u = JSON.parse(buildGenerateUser(analysis, "jd", { q1: "yes" }, "strict")) as Record<
      string,
      unknown
    >;
    expect(u["freedom"]).toBe("strict");
    expect(String(u["reminder"])).toMatch(/never invent/i);
  });

  it("forwards keyword answers and skipped keywords, never an answer for a skipped one", () => {
    const withKw = AnalysisSchema.parse({
      ...analysis,
      questions: [
        { id: "kw-1", q: "Spark?", keywords: ["Spark"] },
        { id: "kw-2", q: "Airflow or Kafka?", keywords: ["Airflow", "Kafka"] },
      ],
    });
    expect(
      keywordAnswers(withKw, { "kw-1": "used it", "kw-2": "airflow at work" }, ["spark", "Kafka"]),
    ).toEqual([{ keywords: ["Airflow"], answer: "airflow at work" }]);
    const u = JSON.parse(
      buildGenerateUser(withKw, "jd", { "kw-1": "used it" }, "reframe", ["Kafka"]),
    ) as Record<string, unknown>;
    expect(u["skipped_keywords"]).toEqual(["Kafka"]);
    expect(u["keyword_answers"]).toEqual([{ keywords: ["Spark"], answer: "used it" }]);
  });
});
