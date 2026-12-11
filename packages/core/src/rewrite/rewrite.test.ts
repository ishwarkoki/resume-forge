import { describe, expect, it } from "vitest";
import { JobSchema, ResumeSchema } from "../schema/resume.ts";
import { checkFieldRewrite, FieldRewriteSchema, rewriteFieldPrompt } from "./rewrite.ts";

const resume = ResumeSchema.parse({
  summary: "Engineer with Python and AWS experience.",
  skills: [{ category: "Cloud", items: ["AWS", "Docker"] }],
  experience: [
    {
      role: "Engineer",
      company: "Acme",
      dates: "2020 - 2022",
      bullets: ["Built Python services on AWS handling 2M events per day"],
    },
  ],
});
const job = JobSchema.parse({
  title: "Backend Engineer",
  company: "Initech",
  must_have: ["Python", "Docker"],
});
const original = "Built Python services on AWS handling 2M events per day";

describe("checkFieldRewrite", () => {
  it("accepts a valid rewording, even if longer", () => {
    expect(
      checkFieldRewrite(
        original,
        "Developed backend Python services on AWS that handle 2M events per day",
        resume,
      ),
    ).toEqual({ ok: true });
  });
  it("allows a tool that already appears elsewhere in the resume", () => {
    expect(
      checkFieldRewrite(
        original,
        "Built Python services on AWS with Docker handling 2M events per day",
        resume,
      ).ok,
    ).toBe(true);
  });
  it("rejects added numbers", () => {
    const r = checkFieldRewrite(
      original,
      "Built Python services on AWS handling 5M events per day",
      resume,
    );
    expect(r.ok).toBe(false);
    expect(
      checkFieldRewrite(
        original,
        "Built Python services on AWS handling 2M events per day in 3 regions",
        resume,
      ).ok,
    ).toBe(false);
  });
  it("rejects new tools and dropped facts", () => {
    expect(
      checkFieldRewrite(
        original,
        "Built Python services on AWS with Kubernetes handling 2M events per day",
        resume,
      ).ok,
    ).toBe(false);
    expect(
      checkFieldRewrite(original, "Built Python services handling 2M events per day", resume).ok,
    ).toBe(false);
  });
  it("rejects too long, multiline, empty, quotes and markers", () => {
    expect(
      checkFieldRewrite(original, `${original} and ${"really ".repeat(30)}well`, resume).ok,
    ).toBe(false);
    expect(
      checkFieldRewrite(
        original,
        "Built Python services\non AWS handling 2M events per day",
        resume,
      ).ok,
    ).toBe(false);
    expect(checkFieldRewrite(original, "  ", resume).ok).toBe(false);
    expect(checkFieldRewrite(original, `"${original}"`, resume).ok).toBe(false);
    expect(checkFieldRewrite(original, `- ${original}`, resume).ok).toBe(false);
    expect(checkFieldRewrite(original, `**${original}**`, resume).ok).toBe(false);
  });
});

describe("rewriteFieldPrompt / schema", () => {
  it("includes field, job keywords and the instruction", () => {
    const p = rewriteFieldPrompt({
      kind: "bullet",
      text: original,
      resume,
      job,
      instruction: "make it punchier",
    });
    expect(p.system).toContain("ONLY JSON");
    expect(p.user).toContain(original);
    expect(p.user).toContain("Docker");
    expect(p.user).toContain("make it punchier");
  });
  it("uses the job-free improve prompt when the job is empty", () => {
    const p = rewriteFieldPrompt({
      kind: "bullet",
      text: original,
      resume,
      job: JobSchema.parse({}),
    });
    expect(p.system).toContain("reword ONE line");
    expect(p.system).not.toMatch(/job|target/i);
    expect(p.user).toContain(original);
    expect(p.user).not.toContain("JOB:");
    expect(p.user).not.toContain("MUST HAVE");
  });
  it("keeps the tailoring prompt when there is a job", () => {
    const p = rewriteFieldPrompt({ kind: "bullet", text: original, resume, job });
    expect(p.system).toContain("fits a target job");
    expect(p.user).toContain("MUST HAVE");
  });
  it("parses the response shape", () => {
    expect(FieldRewriteSchema.parse({ text: "x" })).toEqual({ text: "x" });
    expect(FieldRewriteSchema.safeParse({}).success).toBe(false);
  });
});
