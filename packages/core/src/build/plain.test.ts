import { describe, expect, it } from "vitest";
import { ResumeSchema } from "../schema/resume.ts";
import { resumeToPlainText } from "./plain.ts";

describe("resumeToPlainText", () => {
  it("includes contact, headings, entries and dash bullets", () => {
    const t = resumeToPlainText(
      ResumeSchema.parse({
        basics: {
          name: "Jane Rivera",
          email: "j@x.com",
          phone: "512-555-0142",
          location: "Austin, TX",
          links: [{ label: "GitHub", url: "github.com/j" }],
        },
        summary: "Barista and student.",
        skills: [
          { category: "Languages", items: ["Python", "SQL"] },
          { category: "", items: ["Git"] },
        ],
        experience: [
          {
            role: "Barista",
            company: "Blue Bottle",
            dates: "2023",
            bullets: ["Trained staff", ""],
          },
        ],
        projects: [{ name: "Dash", tech: "Flask", bullets: ["Showed forecasts"] }],
        education: [{ school: "UT Austin", degree: "BS", dates: "2025" }],
        certifications: ["Hackathon award"],
      }),
    );
    expect(t.startsWith("Jane Rivera\nj@x.com | 512-555-0142 | Austin, TX | github.com/j")).toBe(
      true,
    );
    for (const h of [
      "SUMMARY",
      "SKILLS",
      "EXPERIENCE",
      "PROJECTS",
      "EDUCATION",
      "CERTIFICATIONS",
    ]) {
      expect(t).toContain(`\n${h}\n`);
    }
    expect(t).toContain("Languages: Python, SQL\nGit");
    expect(t).toContain("Barista | Blue Bottle | 2023\n- Trained staff");
    expect(t).toContain("UT Austin | BS | 2025");
    expect(t).toContain("- Hackathon award");
    expect(t).not.toContain("- \n");
  });
  it("omits empty sections and handles a blank resume", () => {
    expect(resumeToPlainText(ResumeSchema.parse({}))).toBe("");
    const t = resumeToPlainText(ResumeSchema.parse({ basics: { name: "Al" } }));
    expect(t).toBe("Al");
  });
});
