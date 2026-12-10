import { buildContactIndex, buildFieldIndex } from "@resume-forge/core";
import { describe, expect, it } from "vitest";
import { sampleResume } from "@/test/fixtures.ts";
import {
  groupLines,
  resolveClick,
  resolveSelection,
  resolveTarget,
  sectionAbove,
  type TargetContext,
  type TextItem,
} from "./pick.ts";

const item = (text: string, left: number, top: number, page = 0): TextItem => ({
  text,
  left,
  right: left + text.length * 5,
  top,
  bottom: top + 10,
  page,
});

// A tiny resume page: heading, a role line with dates on the right, and a wrapped bullet.
const items: TextItem[] = [
  item("EXPERIENCE", 10, 100),
  item("Data Engineer", 10, 120),
  item("2020 - 2024", 300, 121),
  item("Built ETL pipelines in Python", 20, 140),
  item("processing 2M rows daily.", 20, 151),
  item("EDUCATION", 10, 200),
  item("BSc Mathematics", 10, 220),
];
const index = buildFieldIndex(sampleResume);

describe("groupLines", () => {
  it("joins runs on the same baseline and keeps reading order", () => {
    const lines = groupLines([...items].reverse());
    expect(lines.map((l) => l.text)).toEqual([
      "EXPERIENCE",
      "Data Engineer 2020 - 2024",
      "Built ETL pipelines in Python",
      "processing 2M rows daily.",
      "EDUCATION",
      "BSc Mathematics",
    ]);
  });

  it("never merges lines from different pages", () => {
    const lines = groupLines([item("Page one", 10, 50, 0), item("Page two", 10, 50, 1)]);
    expect(lines).toHaveLength(2);
  });
});

describe("resolveClick", () => {
  const lines = groupLines(items);

  it("finds the section from the nearest heading above", () => {
    expect(sectionAbove(lines, 3)).toBe("experience");
    expect(sectionAbove(lines, 5)).toBe("education");
    expect(sectionAbove(lines, 0)).toBeNull();
  });

  it("maps either line of a wrapped bullet to the whole bullet", () => {
    for (const at of [2, 3]) {
      const hit = resolveClick(index, lines, at, lines[at]?.text ?? "");
      expect(hit).toMatchObject({ fieldId: "experience.0.bullets", line: 0, kind: "bullet" });
    }
  });

  it("falls back to the clicked run when the line mixes two fields", () => {
    const hit = resolveClick(index, lines, 1, "2020 - 2024");
    expect(hit).toMatchObject({ fieldId: "experience.0.dates", kind: "fact" });
  });

  it("returns null for text that is not on the resume", () => {
    expect(resolveClick(index, groupLines([item("Nothing here at all", 0, 0)]), 0, "")).toBeNull();
  });
});

describe("resolveSelection", () => {
  it("matches a dragged selection inside a bullet", () => {
    const lines = groupLines(items);
    const hit = resolveSelection(index, lines, 2, "ETL pipelines in Python processing");
    expect(hit?.fieldId).toBe("experience.0.bullets");
  });
});

describe("resolveTarget", () => {
  const ctx: TargetContext = { fields: index, contacts: buildContactIndex(sampleResume.basics) };
  const at = (list: TextItem[], text: string) => {
    const lines = groupLines(list);
    return { lines, i: lines.findIndex((l) => l.text.includes(text)) };
  };
  const page: TextItem[] = [
    item("Ada Lovelace", 10, 20),
    item("ada@example.com", 10, 40),
    item("·", 100, 40),
    item("London", 120, 40),
    ...items,
  ];

  it("sends a heading click to its section card", () => {
    const { lines, i } = at(page, "EXPERIENCE");
    expect(resolveTarget(ctx, lines, i, "EXPERIENCE")).toEqual({
      kind: "section",
      section: "experience",
      via: "heading",
    });
  });

  it("recognises letter-spaced headings", () => {
    const spaced = [item("E X P E R I E N C E", 10, 100), item("Some stray words", 10, 120)];
    const lines = groupLines(spaced);
    expect(resolveTarget(ctx, lines, 0, "E X P E R I E N C E")).toMatchObject({
      kind: "section",
      section: "experience",
    });
    expect(resolveTarget(ctx, lines, 1, "Some stray words")).toMatchObject({
      kind: "section",
      section: "experience",
      via: "nearest",
    });
  });

  it("sends header text to its contact field, or the Contact card", () => {
    const { lines, i } = at(page, "Ada Lovelace");
    expect(resolveTarget(ctx, lines, i, "Ada Lovelace")).toEqual({
      kind: "contact",
      fieldId: "basics.name",
    });
    const mail = at(page, "ada@example.com");
    expect(resolveTarget(ctx, mail.lines, mail.i, "ada@example.com")).toEqual({
      kind: "contact",
      fieldId: "basics.email",
    });
    expect(resolveTarget(ctx, mail.lines, mail.i, "·")).toEqual({
      kind: "contact",
      fieldId: null,
    });
  });

  it("picks the contact piece under the pointer when one run holds several", () => {
    const run = "ada@example.com | 555-0100 | London";
    const lines = groupLines([item("Ada Lovelace", 10, 20), item(run, 10, 40)]);
    const target = (frac: number) => resolveTarget(ctx, lines, 1, run, frac);
    expect(target(0.1)).toEqual({ kind: "contact", fieldId: "basics.email" });
    expect(target(0.55)).toEqual({ kind: "contact", fieldId: "basics.phone" });
    expect(target(0.95)).toEqual({ kind: "contact", fieldId: "basics.location" });
    expect(resolveTarget(ctx, lines, 1, run)).toEqual({ kind: "contact", fieldId: null });
  });

  it("sends body text to its field and unmatched body text to its section", () => {
    const { lines, i } = at(page, "Built ETL");
    expect(resolveTarget(ctx, lines, i, "Built ETL pipelines in Python")).toMatchObject({
      kind: "field",
      candidate: { fieldId: "experience.0.bullets" },
    });
    const odd = [item("EDUCATION", 10, 10), item("Zzz qqq", 10, 30)];
    expect(resolveTarget(ctx, groupLines(odd), 1, "Zzz qqq")).toEqual({
      kind: "section",
      section: "education",
      via: "nearest",
    });
  });

  it("returns null for text outside the header and every section", () => {
    const stray = [item("Page two text", 10, 10, 1)];
    expect(resolveTarget(ctx, groupLines(stray), 0, "Page two text")).toBeNull();
  });
});

describe("two-column layouts", () => {
  // Side column on the left (x 10), main column on the right (x 200); rows share baselines.
  const two: TextItem[] = [
    item("Ada Lovelace", 10, 20),
    item("SKILLS", 10, 60),
    item("SUMMARY", 200, 60),
    item("Languages: Python, SQL", 10, 80),
    item("Engineer who builds pipelines.", 200, 80),
    item("EXPERIENCE", 200, 100),
    item("EDUCATION", 10, 100),
    item("BSc Mathematics", 10, 120),
    item("Data Engineer", 200, 120),
  ];

  it("keeps the side column apart from main-column lines on the same baseline", () => {
    const lines = groupLines(two, 2);
    expect(lines.map((l) => l.text)).toContain("Languages: Python, SQL");
    expect(lines.map((l) => l.text)).toContain("Engineer who builds pipelines.");
    expect(groupLines(two, 1).map((l) => l.text)).toContain(
      "Languages: Python, SQL Engineer who builds pipelines.",
    );
  });

  it("finds the nearest heading above within the same column", () => {
    const lines = groupLines(two, 2);
    const idx = (t: string) => lines.findIndex((l) => l.text === t);
    expect(sectionAbove(lines, idx("BSc Mathematics"))).toBe("education");
    expect(sectionAbove(lines, idx("Data Engineer"))).toBe("experience");
    expect(sectionAbove(lines, idx("Engineer who builds pipelines."))).toBe("summary");
    expect(sectionAbove(lines, idx("Languages: Python, SQL"))).toBe("skills");
  });
});
