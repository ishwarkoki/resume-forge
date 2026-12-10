import { describe, expect, it } from "vitest";
import { describeSavings, diffWords } from "./diff.ts";

describe("diffWords", () => {
  it("marks removed words in before and new words in after", () => {
    const d = diffWords("Responsible for building ETL pipelines", "Built ETL pipelines");
    expect(d.before.filter((s) => s.changed).map((s) => s.text)).toEqual([
      "Responsible",
      "for",
      "building",
    ]);
    expect(d.after.filter((s) => s.changed).map((s) => s.text)).toEqual(["Built"]);
  });
  it("ignores case and punctuation and handles repeated words", () => {
    const d = diffWords("Data, data and", "data data");
    expect(d.before.filter((s) => s.changed).map((s) => s.text)).toEqual(["and"]);
  });
});

describe("describeSavings", () => {
  it("speaks in characters and lines", () => {
    expect(describeSavings(0)).toBe("No space saved yet");
    expect(describeSavings(40)).toContain("less than a line");
    expect(describeSavings(200)).toContain("~2 lines");
  });
});
