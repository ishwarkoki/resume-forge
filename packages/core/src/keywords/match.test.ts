import { describe, expect, it } from "vitest";
import { scoreResume } from "../ats/score.ts";
import { ResumeSchema } from "../schema/resume.ts";
import { containsKeyword, keywordKeys, resumeLines, tokenize } from "./match.ts";

describe("tokenize", () => {
  it("lowercases, strips accents, folds plurals and joins dotted names", () => {
    expect(tokenize("Node.js")).toEqual(tokenize("NodeJS"));
    expect(tokenize("Pipelines, APIs")).toEqual(["pipelin", "api"]);
    expect(tokenize("Café")).toEqual(["cafe"]);
    expect(tokenize("C++ and C#")).toEqual(["c++", "and", "c#"]);
    expect(tokenize("CI/CD")).toEqual(["ci", "cd"]);
    expect(tokenize(".NET")).toEqual(["dotnet"]);
  });
  it("drops filler words on request", () => {
    expect(tokenize("Experience with Kubernetes", false)).toEqual(["kubernet"]);
  });
});

describe("containsKeyword", () => {
  it.each([
    ["Built services in node.js", "Node.js"],
    ["Built services in NodeJS", "Node.js"],
    ["Built services in Node JS", "Node.js"],
    ["Wrote C++ and Rust", "C++"],
    ["Wrote C# services", "C#"],
    ["Designed REST APIs", "REST API"],
    ["Designed REST API", "REST APIs"],
    ["Set up CI / CD pipelines", "CI/CD"],
    ["Used machine-learning models", "Machine Learning"],
    ["Ran Kubernetes clusters", "k8s"],
    ["Ran k8s clusters", "Kubernetes (K8s)"],
    ["PostgreSQL tuning", "Postgres"],
    ["Wrote PySpark jobs", "Apache Spark"],
    ["Strong SQL, Python", "Experience with SQL"],
    ["Built data pipelines", "data pipeline"],
    ["Automated model tested weekly", "Model testing"],
    ["Tuned ML models", "Machine Learning"],
  ])("%s -> %s", (text, kw) => {
    expect(containsKeyword(text, kw)).toBe(true);
  });

  it.each([
    ["I know JavaScript", "Java"],
    ["Built dashboards", "Spark"],
    ["Used Python", "Python 4"],
    ["machine, learning", "Machine Learning"],
    ["Docker containers", "Kubernetes"],
    ["Wrote C code", "C++"],
    ["", "Python"],
  ])("does not match %s -> %s", (text, kw) => {
    expect(containsKeyword(text, kw)).toBe(false);
  });

  it("ignores empty keywords", () => {
    expect(containsKeyword("anything", "  ")).toBe(false);
  });

  it("covers a long job phrase when one line has most of its words", () => {
    const phrase = "distributed data processing frameworks";
    expect(containsKeyword("Built distributed frameworks for data processing", phrase)).toBe(true);
    expect(containsKeyword("Built frameworks.\nProcessed data.", phrase)).toBe(false);
  });

  it("treats a parenthetical list as not an alias", () => {
    expect(keywordKeys("AWS (S3, Lambda)").has("lambda")).toBe(false);
    expect(keywordKeys("AWS (S3, Lambda)").has("aws")).toBe(true);
  });
});

describe("scoreResume", () => {
  const resume = ResumeSchema.parse({
    skills: [{ category: "Tools", items: ["NodeJS", "K8s", "Postgres"] }],
    experience: [{ role: "Dev", company: "X", bullets: ["Designed REST APIs with CI/CD"] }],
  });
  it("counts aliases, plurals and punctuation variants as covered", () => {
    const r = scoreResume(resume, {
      must_have: ["Node.js", "Kubernetes", "PostgreSQL", "REST API"],
      nice_to_have: ["CI / CD", "Rust"],
    });
    expect(r.missing).toEqual(["Rust"]);
    expect(r.score).toBe(Math.round((100 * 13) / 14));
  });
  it("lists each keyword once even when both tiers repeat it", () => {
    const r = scoreResume(resume, { must_have: ["Rust", " rust "], nice_to_have: ["RUST"] });
    expect(r.hits).toHaveLength(1);
  });
});

describe("resumeLines", () => {
  it("carries field ids so a line can be edited", () => {
    const lines = resumeLines(
      ResumeSchema.parse({ experience: [{ role: "R", company: "C", bullets: ["a b", "c d"] }] }),
    );
    expect(lines.find((l) => l.text === "c d")).toMatchObject({
      id: "experience.0.bullets.1",
      entry: 0,
      bullet: true,
    });
  });
});
