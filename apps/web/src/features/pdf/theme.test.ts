import { DEFAULT_LAYOUT } from "@resume-forge/core";
import { describe, expect, it } from "vitest";
import { THEMES, themeFor } from "./theme.ts";

describe("themeFor", () => {
  it("keeps the template's own colours on auto or when unset", () => {
    expect(themeFor(DEFAULT_LAYOUT)).toEqual(THEMES.classic);
    expect(themeFor({ ...DEFAULT_LAYOUT, template: "modern", accent: "auto" })).toEqual(
      THEMES.modern,
    );
  });
  it("applies the accent to the name and headings only", () => {
    const t = themeFor({ ...DEFAULT_LAYOUT, template: "modern", accent: "crimson" });
    expect(t.nameColor).toBe("#b91c1c");
    expect(t.headingColor).toBe("#b91c1c");
    expect(t.muted).toBe(THEMES.modern.muted);
    expect(t.headingRule).toBe(THEMES.modern.headingRule);
  });
  it("lets Classic's heading rule follow the accent", () => {
    expect(themeFor({ ...DEFAULT_LAYOUT, accent: "teal" }).headingRule).toBe("#0f766e");
  });
});
