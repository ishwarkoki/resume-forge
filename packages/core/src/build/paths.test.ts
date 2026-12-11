import { describe, expect, it } from "vitest";
import { ResumeSchema, type Resume } from "../schema/resume.ts";
import { getField, removeBullet, removeEntries, setField, tidyLine } from "./paths.ts";

const r: Resume = ResumeSchema.parse({
  basics: { name: "Jane", email: "j@x.com", phone: "5", location: "Austin" },
  summary: "Hi",
  skills: [{ category: "Languages", items: ["Python", "SQL"] }],
  experience: [
    { role: "Barista", company: "Cafe", location: "TX", dates: "2023", bullets: ["a", "b"] },
    { role: "Dev", company: "Shop", bullets: ["c"] },
  ],
  projects: [{ name: "P", tech: "Go", dates: "", link: "x.dev", bullets: ["p1"] }],
  education: [{ school: "UT", degree: "BS", location: "", dates: "2025", details: "GPA" }],
  certifications: ["AWS"],
});

describe("getField", () => {
  it("reads every kind of path", () => {
    expect(getField(r, "summary")).toBe("Hi");
    expect(getField(r, "basics.email")).toBe("j@x.com");
    expect(getField(r, "experience.0.company")).toBe("Cafe");
    expect(getField(r, "experience.1.bullets.0")).toBe("c");
    expect(getField(r, "projects.0.link")).toBe("x.dev");
    expect(getField(r, "education.0.details")).toBe("GPA");
    expect(getField(r, "skills.0.items")).toBe("Python, SQL");
    expect(getField(r, "certifications.0")).toBe("AWS");
  });
  it("returns undefined for unknown or out-of-range paths", () => {
    for (const p of [
      "",
      "nope",
      "basics.links",
      "experience.9.role",
      "experience.0.bogus",
      "experience.0.bullets.7",
      "experience.x.role",
      "skills.4.items",
      "certifications.3",
      "experience.0.bullets",
    ]) {
      expect(getField(r, p)).toBeUndefined();
    }
  });
});

describe("setField", () => {
  it("returns new objects and leaves the input alone", () => {
    const next = setField(r, "experience.0.dates", "2024");
    expect(next).not.toBe(r);
    expect(next.experience[0]?.dates).toBe("2024");
    expect(r.experience[0]?.dates).toBe("2023");
    expect(next.experience[1]).toBe(r.experience[1]);
  });
  it("sets summary, basics, facts, skills and certifications", () => {
    expect(setField(r, "summary", "x").summary).toBe("x");
    expect(setField(r, "basics.name", "Bo").basics.name).toBe("Bo");
    expect(setField(r, "projects.0.tech", "Rust").projects[0]?.tech).toBe("Rust");
    expect(setField(r, "education.0.school", "MIT").education[0]?.school).toBe("MIT");
    expect(setField(r, "skills.0.items", "A, B ,, C").skills[0]?.items).toEqual(["A", "B", "C"]);
    expect(setField(r, "certifications.0", "GCP").certifications).toEqual(["GCP"]);
    expect(setField(r, "certifications.1", "GCP").certifications).toEqual(["AWS", "GCP"]);
  });
  it("replaces a bullet and appends when the index equals the length", () => {
    expect(setField(r, "experience.0.bullets.1", "B2").experience[0]?.bullets).toEqual(["a", "B2"]);
    expect(setField(r, "experience.0.bullets.2", "z").experience[0]?.bullets).toEqual([
      "a",
      "b",
      "z",
    ]);
    expect(setField(r, "projects.0.bullets.1", "p2").projects[0]?.bullets).toEqual(["p1", "p2"]);
  });
  it("ignores unknown paths", () => {
    for (const p of [
      "experience.5.role",
      "experience.0.bullets.9",
      "bogus",
      "skills.3.items",
      "certifications.5",
      "projects.0.role",
    ]) {
      expect(setField(r, p, "x")).toBe(r);
    }
  });
});

describe("removeBullet and removeEntries", () => {
  it("removes one bullet", () => {
    expect(removeBullet(r, "experience.0.bullets.0").experience[0]?.bullets).toEqual(["b"]);
    expect(removeBullet(r, "projects.0.bullets.0").projects[0]?.bullets).toEqual([]);
  });
  it("ignores bad bullet paths", () => {
    expect(removeBullet(r, "experience.0.bullets.9")).toBe(r);
    expect(removeBullet(r, "experience.0.role")).toBe(r);
    expect(removeBullet(r, "experience.4.bullets.0")).toBe(r);
  });
  it("drops entries by original index across sections", () => {
    const out = removeEntries(r, [
      "experience.0",
      "education.0",
      "projects.9",
      "bogus",
      "experience.1.x",
    ]);
    expect(out.experience.map((e) => e.role)).toEqual(["Dev"]);
    expect(out.education).toEqual([]);
    expect(out.projects).toHaveLength(1);
  });
  it("is a no-op for no keys", () => {
    expect(removeEntries(r, [])).toEqual(r);
  });
});

describe("tidyLine", () => {
  it("trims, collapses spaces, strips markers and capitalises", () => {
    expect(tidyLine("  - built   a site ")).toBe("Built a site");
    expect(tidyLine("• trained staff")).toBe("Trained staff");
    expect(tidyLine("1. ran events")).toBe("Ran events");
    expect(tidyLine("*wrote docs")).toBe("Wrote docs");
    expect(tidyLine("   ")).toBe("");
    expect(tidyLine("Already fine")).toBe("Already fine");
  });
});
