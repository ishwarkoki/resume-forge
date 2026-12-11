import { describe, expect, it } from "vitest";
import { ResumeSchema, type Resume } from "../schema/resume.ts";
import { extractionIsEmpty, finishExtraction, verifyExtraction } from "./verify.ts";
import { NotesExtractionSchema } from "./types.ts";

const NOTES = `Jane Rivera
jane.rivera@example.com, 512-555-0142, github.com/janerivera
Austin, TX

Barista at Blue Bottle Coffee, summer 2023 to june '24
- trained new hires on the espresso machine
- helped with inventory counts

Freelance web dev, 2 years
- built a booking site for a salon using React and Node.js

Project: Weather Dash (Python, Flask) - shows forecasts for my city

UT Austin, BS in Computer Science, graduating May 2025
Skills: Python, React, SQL
Won the department hackathon award`;

const resume = (over: Record<string, unknown>): Resume => ResumeSchema.parse(over);

describe("verifyExtraction", () => {
  it("keeps everything the notes say, including case differences", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        basics: {
          name: "Jane Rivera",
          email: "jane.rivera@example.com",
          phone: "512-555-0142",
          location: "Austin, TX",
          links: [{ label: "GitHub", url: "github.com/janerivera" }],
        },
        experience: [
          {
            role: "barista",
            company: "blue bottle coffee",
            dates: "Summer 2023 to Jun 2024",
            bullets: ["Trained new hires on the espresso machine"],
          },
        ],
        education: [{ school: "UT Austin", degree: "BS in Computer Science", dates: "May 2025" }],
        skills: [{ category: "Languages", items: ["Python", "SQL"] }],
        certifications: ["Hackathon award"],
      }),
      NOTES,
    );
    expect(flags).toEqual([]);
    expect(profile.experience[0]?.company).toBe("blue bottle coffee");
    expect(profile.experience[0]?.dates).toBe("Summer 2023 to Jun 2024");
    expect(profile.basics.links).toHaveLength(1);
    expect(profile.certifications).toEqual(["Hackathon award"]);
  });

  it("blanks an invented employer and invented dates, with a restorable flag", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        experience: [
          {
            role: "Freelance web dev",
            company: "Self-employed",
            dates: "2022 - 2024",
            bullets: ["Built a booking site for a salon using React and Node.js"],
          },
        ],
      }),
      NOTES,
    );
    const e = profile.experience[0];
    expect(e?.company).toBe("");
    expect(e?.dates).toBe("");
    expect(e?.role).toBe("Freelance web dev");
    expect(e?.bullets).toHaveLength(1);
    const company = flags.find((f) => f.path === "experience.0.company");
    expect(company?.kind).toBe("unsupported_value");
    expect(company?.value).toBe("Self-employed");
    expect(company?.message).toBe(
      `We couldn't find "Self-employed" in your notes, so we left it blank.`,
    );
    expect(flags.find((f) => f.path === "experience.0.dates")?.value).toBe("2022 - 2024");
    expect(new Set(flags.map((f) => f.id)).size).toBe(flags.length);
  });

  it("accepts Jun 2024 from june '24 and rejects dates computed from a duration", () => {
    const ok = verifyExtraction(
      resume({ experience: [{ role: "Barista", dates: "Jun 2024" }] }),
      NOTES,
    );
    expect(ok.profile.experience[0]?.dates).toBe("Jun 2024");
    const bad = verifyExtraction(
      resume({ experience: [{ role: "Web dev", dates: "2022 - 2024" }] }),
      "Freelance web dev, 2 years",
    );
    expect(bad.profile.experience[0]?.dates).toBe("");
  });

  it("blanks a fake email, phone, name, location and link", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        basics: {
          name: "Jane Q Public",
          email: "jane@gmail.com",
          phone: "512-555-9999",
          location: "Dallas, TX",
          links: [
            { label: "LinkedIn", url: "linkedin.com/in/jane" },
            { label: "GitHub", url: "github.com/janerivera" },
          ],
        },
      }),
      NOTES,
    );
    expect(profile.basics).toMatchObject({ name: "", email: "", phone: "", location: "" });
    expect(profile.basics.links).toEqual([{ label: "GitHub", url: "github.com/janerivera" }]);
    expect(flags.map((f) => f.path).sort()).toEqual(
      ["basics.email", "basics.links.0", "basics.location", "basics.name", "basics.phone"].sort(),
    );
  });

  it("drops an invented skill with one flag listing it", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        skills: [{ category: "Tech", items: ["Python", "Kubernetes", "Terraform", "SQL"] }],
      }),
      NOTES,
    );
    expect(profile.skills).toEqual([{ category: "Tech", items: ["Python", "SQL"] }]);
    const f = flags.filter((x) => x.kind === "dropped_skill");
    expect(f).toHaveLength(1);
    expect(f[0]?.path).toBe("skills");
    expect(f[0]?.value).toBe("Kubernetes, Terraform");
  });

  it("removes a group whose skills are all invented", () => {
    const { profile } = verifyExtraction(
      resume({ skills: [{ category: "Cloud", items: ["AWS"] }] }),
      NOTES,
    );
    expect(profile.skills).toEqual([]);
  });

  it("removes bullets that add metrics, tools or claims, flagged on the entry", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        experience: [
          {
            role: "Barista",
            company: "Blue Bottle Coffee",
            bullets: [
              "Trained new hires on the espresso machine",
              "Trained 40 new hires on the espresso machine",
              "Led a team using Kubernetes to cut wait times by 30%",
              "I trained new hires",
            ],
          },
        ],
      }),
      NOTES,
    );
    expect(profile.experience[0]?.bullets).toEqual(["Trained new hires on the espresso machine"]);
    const dropped = flags.filter((f) => f.kind === "dropped_line");
    expect(dropped).toHaveLength(3);
    expect(dropped.every((f) => f.path === "experience.0")).toBe(true);
    expect(dropped[0]?.value).toContain("40");
  });

  it("drops an ungrounded summary and certification", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        summary: "Seasoned engineer with extensive Kubernetes expertise.",
        certifications: ["AWS Solutions Architect", "Hackathon award"],
      }),
      NOTES,
    );
    expect(profile.summary).toBe("");
    expect(profile.certifications).toEqual(["Hackathon award"]);
    expect(flags.map((f) => f.path).sort()).toEqual(["certifications.0", "summary"]);
  });

  it("checks project and education fields too", () => {
    const { profile } = verifyExtraction(
      resume({
        projects: [
          {
            name: "Weather Dash",
            tech: "Python, Flask, Docker",
            dates: "2021",
            link: "weather.dev",
          },
        ],
        education: [
          {
            school: "MIT",
            degree: "BS in Computer Science",
            dates: "May 2025",
            details: "GPA 4.0",
          },
        ],
      }),
      NOTES,
    );
    expect(profile.projects[0]).toMatchObject({
      name: "Weather Dash",
      tech: "",
      dates: "",
      link: "",
    });
    expect(profile.education[0]).toMatchObject({
      school: "",
      degree: "BS in Computer Science",
      details: "",
    });
  });

  it("prunes empty entries but keeps flagged ones and renumbers flag paths", () => {
    const { profile, flags } = verifyExtraction(
      resume({
        experience: [
          { role: "", company: "", bullets: [] },
          { role: "Barista", company: "Blue Bottle Coffee" },
          { role: "CTO", company: "Acme", dates: "2020" },
        ],
      }),
      NOTES,
    );
    expect(profile.experience.map((e) => e.role)).toEqual(["Barista", ""]);
    expect(flags.map((f) => f.path).sort()).toEqual([
      "experience.1.company",
      "experience.1.dates",
      "experience.1.role",
    ]);
  });

  it("notes with no dates leave dates blank and invent nothing", () => {
    const { profile } = verifyExtraction(
      resume({ experience: [{ role: "Cook", company: "Acme", dates: "2019 - 2021" }] }),
      "I was a cook at a diner",
    );
    expect(profile.experience[0]).toMatchObject({ role: "Cook", company: "", dates: "" });
  });
});

describe("extractionIsEmpty", () => {
  it("is true without work, projects, school or skills", () => {
    expect(extractionIsEmpty(resume({ basics: { name: "Al" }, summary: "x" }))).toBe(true);
    expect(extractionIsEmpty(resume({ experience: [{ role: "", bullets: [] }] }))).toBe(true);
  });
  it("is false with any of them", () => {
    expect(extractionIsEmpty(resume({ experience: [{ role: "Cook" }] }))).toBe(false);
    expect(extractionIsEmpty(resume({ projects: [{ name: "P" }] }))).toBe(false);
    expect(extractionIsEmpty(resume({ education: [{ school: "UT" }] }))).toBe(false);
    expect(extractionIsEmpty(resume({ skills: [{ category: "", items: ["Go"] }] }))).toBe(false);
  });
});

describe("finishExtraction", () => {
  const raw = NotesExtractionSchema.parse({
    profile: {
      experience: [
        {
          role: "Barista",
          company: "Blue Bottle Coffee",
          dates: "Summer 2023",
          bullets: ["Trained new hires on the espresso machine"],
        },
        { role: "Freelance web dev", company: "Self-employed", dates: "2022 - 2024", bullets: [] },
      ],
      skills: [{ category: "", items: ["Python", "Kubernetes"] }],
    },
    job: {
      company: "Acme",
      title: "Engineer",
      must_have: ["Kubernetes", "Python"],
      nice_to_have: [],
    },
    questions: [
      { id: "q1", q: "What percentage did you improve sales by?" },
      { id: "q2", q: "Do you have a portfolio link?" },
    ],
    unplaced: ["Won the department hackathon award", "Totally invented line"],
  });

  it("verifies, plans questions and leaves the job null without a posting", () => {
    const ex = finishExtraction(raw, NOTES, "");
    expect(ex.job).toBeNull();
    expect(ex.keywordQuestions).toEqual([]);
    expect(ex.flags.length).toBeGreaterThan(0);
    expect(ex.profile.experience[1]?.company).toBe("");
    const kinds = ex.questions.map((q) => q.kind);
    expect(kinds).toContain("missing");
    expect(kinds).toContain("no_bullets");
    const model = ex.questions.filter((q) => q.kind === "model").map((q) => q.q);
    expect(model).toContain("Do you have a portfolio link?");
    expect(model.some((q) => q.includes("percentage"))).toBe(false);
    expect(model.some((q) => q.includes("hackathon"))).toBe(true);
    expect(model.some((q) => q.includes("invented"))).toBe(false);
    expect(ex.questions.map((q) => q.id)[0]).toBe("note-1");
  });

  it("keeps the job and plans keyword questions with a posting", () => {
    const ex = finishExtraction(raw, NOTES, "We need Kubernetes and Python");
    expect(ex.job?.company).toBe("Acme");
    const kw = ex.keywordQuestions.flatMap((q) => q.keywords);
    expect(kw).toContain("Kubernetes");
    expect(kw).not.toContain("Python");
    expect(ex.keywordQuestions[0]?.id).toMatch(/^kw-/);
  });
});
