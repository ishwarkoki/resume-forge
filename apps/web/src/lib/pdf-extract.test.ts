import { describe, expect, it } from "vitest";
import { assemblePageText, joinPages, needsOcr } from "./pdf-extract.ts";

describe("assemblePageText", () => {
  it("groups pieces on the same baseline into one line", () => {
    const text = assemblePageText([
      { str: "Ada ", y: 700 },
      { str: "Lovelace", y: 700.4 },
      { str: "Engineer", y: 680 },
    ]);
    expect(text).toBe("Ada Lovelace\nEngineer");
  });

  it("breaks on hasEOL and collapses whitespace", () => {
    const text = assemblePageText([
      { str: "  Skills:   Python ", y: 10, hasEOL: true },
      { str: "SQL", y: 10 },
    ]);
    expect(text).toBe("Skills: Python\nSQL");
  });

  it("returns empty string for no content", () => {
    expect(assemblePageText([])).toBe("");
  });
});

describe("joinPages / needsOcr", () => {
  it("separates pages with a blank line and skips empty ones", () => {
    expect(joinPages(["a", " ", "b"])).toBe("a\n\nb");
  });
  it("flags sparse text for OCR (under 200 non-space chars)", () => {
    expect(needsOcr("short text")).toBe(true);
    expect(needsOcr("word ".repeat(100))).toBe(false);
  });
});
