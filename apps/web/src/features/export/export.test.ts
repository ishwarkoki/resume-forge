import { describe, expect, it } from "vitest";
import { sampleGeneration } from "@/test/fixtures.ts";
import { baseFilename, buildJson, buildTex } from "./export.ts";

const { resume, cover_letter: letter } = sampleGeneration;

describe("export helpers", () => {
  it("builds resume LaTeX containing the candidate name", () => {
    const tex = buildTex("resume", resume, letter);
    expect(tex).toContain("\\documentclass");
    expect(tex).toContain("Ada Lovelace");
  });
  it("builds cover letter LaTeX with the body", () => {
    const tex = buildTex("cover", resume, letter);
    expect(tex).toContain("I would love to join Acme.");
  });
  it("round-trips JSON", () => {
    const parsed: unknown = JSON.parse(buildJson(resume, letter));
    expect(parsed).toEqual({ resume, cover_letter: letter });
  });
  it("puts the layout in the JSON and follows its section order in the tex", () => {
    const layout = {
      template: "deedy" as const,
      order: [
        "education",
        "experience",
        "summary",
        "skills",
        "projects",
        "certifications",
      ] as const,
      hidden: [],
    };
    const l = { ...layout, order: [...layout.order] };
    expect(JSON.parse(buildJson(resume, letter, l))).toMatchObject({
      layout: { template: "deedy" },
    });
    const tex = buildTex("resume", resume, letter, l);
    expect(tex.indexOf("\\section{Education}")).toBeLessThan(tex.indexOf("\\section{Experience}"));
  });
  it("derives filenames from the name", () => {
    expect(baseFilename(resume, "resume")).toBe("Ada_Lovelace_Resume");
    expect(baseFilename(resume, "cover")).toBe("Ada_Lovelace_Cover_Letter");
  });
});
