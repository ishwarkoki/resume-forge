import { describe, expect, it } from "vitest";
import {
  ACCENTS,
  accentHex,
  DEFAULT_LAYOUT,
  LayoutSchema,
  moveItem,
  normalizeOrder,
  pruneBlankEntries,
  visibleSections,
  type Layout,
} from "./layout.ts";
import { ResumeSchema } from "./resume.ts";

const resume = ResumeSchema.parse({
  summary: "Hi",
  skills: [{ category: "Lang", items: ["TS"] }],
  experience: [{ role: "Dev", company: "Acme", bullets: ["x"] }],
  education: [{ school: "MIT" }],
});

describe("moveItem", () => {
  it("moves an item down, up, and clamps", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 1, 99)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
  });
  it("does not mutate its input", () => {
    const input = ["a", "b"];
    moveItem(input, 0, 1);
    expect(input).toEqual(["a", "b"]);
  });
});

describe("normalizeOrder", () => {
  it("dedupes and appends missing sections", () => {
    const out = normalizeOrder(["education", "summary", "education"]);
    expect(out.slice(0, 2)).toEqual(["education", "summary"]);
    expect(new Set(out).size).toBe(6);
  });
});

describe("visibleSections", () => {
  it("skips empty and hidden sections and keeps the user's order", () => {
    const layout: Layout = {
      ...DEFAULT_LAYOUT,
      order: ["education", "experience", "summary", "skills", "projects", "certifications"],
      hidden: ["summary"],
    };
    expect(visibleSections(resume, layout)).toEqual(["education", "experience", "skills"]);
  });
});

describe("LayoutSchema", () => {
  it("falls back to defaults on garbage", () => {
    expect(LayoutSchema.parse({ template: "nope", order: "x", hidden: 3 })).toEqual(DEFAULT_LAYOUT);
  });
});

describe("blank entries", () => {
  const blank = { role: "", company: "", location: "", dates: "", bullets: ["  "] };
  it("do not make a section visible", () => {
    const r = ResumeSchema.parse({ experience: [blank], projects: [{ name: " " }] });
    expect(visibleSections(r, DEFAULT_LAYOUT)).toEqual([]);
  });
  it("pruneBlankEntries drops them but keeps real ones", () => {
    const r = ResumeSchema.parse({
      experience: [blank, { role: "Dev", company: "Acme" }],
      education: [{ school: "" }],
    });
    const p = pruneBlankEntries(r);
    expect(p.experience).toHaveLength(1);
    expect(p.experience[0]?.role).toBe("Dev");
    expect(p.education).toHaveLength(0);
  });
});

function luminance(hex: string): number {
  const channel = (i: number): number => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

describe("accent colours", () => {
  it("all read at 4.5:1 or better on white", () => {
    for (const a of ACCENTS) {
      const ratio = 1.05 / (luminance(a.hex) + 0.05);
      expect(ratio, a.name).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("resolves ids and treats auto/undefined as the template colour", () => {
    expect(accentHex("blue")).toBe("#1d4ed8");
    expect(accentHex("auto")).toBeNull();
    expect(accentHex(undefined)).toBeNull();
  });
  it("tolerates older saved layouts without an accent and bad values", () => {
    expect(
      LayoutSchema.parse({ template: "modern", order: [], hidden: [] }).accent,
    ).toBeUndefined();
    expect(LayoutSchema.parse({ accent: "hotpink" }).accent).toBe("auto");
    expect(LayoutSchema.parse({ accent: "teal" }).accent).toBe("teal");
  });
});
