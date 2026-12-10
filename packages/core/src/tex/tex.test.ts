import { describe, expect, it } from "vitest";
import { CoverLetterSchema, ResumeSchema } from "../schema/resume.ts";
import { coverLetterToTex, escapeTex, resumeToTex } from "./tex.ts";

describe("escapeTex", () => {
  it("escapes LaTeX special characters", () => {
    expect(escapeTex("50% & C# _x_ $5 {a}")).toBe("50\\% \\& C\\# \\_x\\_ \\$5 \\{a\\}");
  });
});

describe("resumeToTex", () => {
  const r = ResumeSchema.parse({
    basics: { name: "Jane & Co", email: "j@x.com" },
    experience: [{ role: "Dev", company: "Acme", dates: "2020", bullets: ["Cut cost 20%"] }],
  });
  it("renders a complete, escaped document", () => {
    const t = resumeToTex(r);
    expect(t).toContain("\\begin{document}");
    expect(t).toContain("Jane \\& Co");
    expect(t).toContain("\\item Cut cost 20\\%");
    expect(t.trimEnd().endsWith("\\end{document}")).toBe(true);
  });
  it("omits empty sections", () => {
    expect(resumeToTex(r)).not.toContain("\\section{Projects}");
  });
});

describe("coverLetterToTex", () => {
  it("includes paragraphs and signature", () => {
    const r = ResumeSchema.parse({ basics: { name: "Jane" } });
    const c = CoverLetterSchema.parse({ paragraphs: ["Hello 100%."] });
    const t = coverLetterToTex(r, c);
    expect(t).toContain("Hello 100\\%.");
    expect(t).toContain("Dear Hiring Manager,");
  });
});

describe("resumeToTex layout", () => {
  const r = ResumeSchema.parse({
    summary: "Hello there",
    experience: [{ role: "Dev", company: "Acme", bullets: ["x"] }],
    education: [{ school: "MIT" }],
  });
  it("follows the section order and drops hidden sections", () => {
    const t = resumeToTex(r, {
      template: "classic",
      order: ["education", "experience", "summary", "skills", "projects", "certifications"],
      hidden: ["summary"],
    });
    expect(t.indexOf("\\section{Education}")).toBeLessThan(t.indexOf("\\section{Experience}"));
    expect(t).not.toContain("\\section{Summary}");
  });
});

describe("LaTeX safety", () => {
  it("escapes characters that OT1 fonts render as other glyphs", () => {
    expect(escapeTex("a<b | c>d")).toBe("a\\textless{}b \\textbar{} c\\textgreater{}d");
  });
  it("escapes # and % in link targets and falls back to the url for the label", () => {
    const r = ResumeSchema.parse({
      basics: {
        name: "Jane",
        links: [{ label: "", url: "https://x.com/a#frag?q=50%" }],
      },
    });
    const t = resumeToTex(r);
    expect(t).toContain("\\href{https://x.com/a\\#frag?q=50\\%}");
    expect(t).toContain("{https://x.com/a\\#frag?q=50\\%}");
  });
  it("skips entries with no content", () => {
    const r = ResumeSchema.parse({
      experience: [{ role: "", company: "", location: "", dates: "", bullets: [""] }],
    });
    expect(resumeToTex(r)).not.toContain("\\section{Experience}");
  });
});
