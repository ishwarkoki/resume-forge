import { describe, expect, it } from "vitest";
import {
  buildGround,
  checkGroundedLine,
  supportsContact,
  supportsDates,
  supportsName,
} from "./ground.ts";

const NOTES = `Jane Rivera, jane@example.com, (512) 555-0142, github.com/janer
Barista at Blue Bottle, summer 2023 to june '24, still working there
Built a booking site with React and Node.js
UT Austin, BS in Computer Science, graduating May 2025`;
const g = buildGround([NOTES]);

describe("buildGround", () => {
  it("indexes years, digits and compact text", () => {
    expect(g.years.has("2023")).toBe(true);
    expect(g.years.has("2024")).toBe(true);
    expect(g.years.has("2025")).toBe(true);
    expect(g.digits).toContain("5125550142");
    expect(g.compact).toContain("github.com/janer");
    expect(g.facts.names.has("react")).toBe(true);
    expect(g.words.has("barista")).toBe(true);
  });
  it("skips blank parts", () => {
    expect(buildGround(["", "  "]).text).toBe("");
  });
});

describe("supportsName", () => {
  it("accepts names in the notes regardless of case", () => {
    expect(supportsName(g, "blue bottle")).toBe(true);
    expect(supportsName(g, "Blue Bottle")).toBe(true);
    expect(supportsName(g, "UT Austin")).toBe(true);
    expect(supportsName(g, "Computer Science")).toBe(true);
    expect(supportsName(g, "Node.js")).toBe(true);
  });
  it("accepts aliases and empty values", () => {
    expect(supportsName(buildGround(["I use js daily"]), "JavaScript")).toBe(true);
    expect(supportsName(g, "")).toBe(true);
  });
  it("rejects names the notes lack", () => {
    expect(supportsName(g, "Self-employed")).toBe(false);
    expect(supportsName(g, "Google")).toBe(false);
    expect(supportsName(g, "Kubernetes")).toBe(false);
    expect(supportsName(g, "Blue Bottle Roasters")).toBe(false);
  });
});

describe("supportsDates", () => {
  it("accepts dates written in the notes", () => {
    expect(supportsDates(g, "Summer 2023")).toBe(true);
    expect(supportsDates(g, "summer 2023 to june 2024")).toBe(true);
    expect(supportsDates(g, "Jun 2024")).toBe(true);
    expect(supportsDates(g, "Jun '24")).toBe(true);
    expect(supportsDates(g, "May 2025")).toBe(true);
    expect(supportsDates(g, "Expected May 2025")).toBe(true);
    expect(supportsDates(g, "2023 - Present")).toBe(true);
    expect(supportsDates(g, "")).toBe(true);
  });
  it("rejects invented years, months and seasons", () => {
    expect(supportsDates(g, "2022 - 2024")).toBe(false);
    expect(supportsDates(g, "Jan 2024")).toBe(false);
    expect(supportsDates(g, "Winter 2023")).toBe(false);
    expect(supportsDates(g, "2019")).toBe(false);
    expect(supportsDates(g, "Jun '19")).toBe(false);
    expect(supportsDates(g, "06/2024")).toBe(false);
  });
  it("does not compute dates from a duration", () => {
    const d = buildGround(["Freelance web dev for 2 years"]);
    expect(supportsDates(d, "2022 - 2024")).toBe(false);
    expect(supportsDates(d, "2 years")).toBe(true);
    expect(supportsDates(d, "Sept 2022")).toBe(false);
  });
  it("needs the notes to say present", () => {
    const none = buildGround(["Barista 2023 to 2024"]);
    expect(supportsDates(none, "2023 - Present")).toBe(false);
    expect(supportsDates(none, "2023 - Current")).toBe(false);
    expect(supportsDates(g, "2023 - Now")).toBe(true);
    expect(supportsDates(buildGround(["2023, ongoing"]), "2023 - Present")).toBe(true);
  });
  it("rejects unknown words and numbers", () => {
    expect(supportsDates(g, "2023 sabbatical")).toBe(false);
    expect(supportsDates(g, "2023 to 14")).toBe(false);
    expect(supportsDates(buildGround(["worked 14 weeks in 2023"]), "14 weeks 2023")).toBe(true);
  });
});

describe("supportsContact", () => {
  it("matches literal contact details", () => {
    expect(supportsContact(g, "email", "Jane@Example.com")).toBe(true);
    expect(supportsContact(g, "phone", "512-555-0142")).toBe(true);
    expect(supportsContact(g, "phone", "+1 (512) 555 0142")).toBe(false);
    expect(supportsContact(g, "url", "https://www.github.com/janer/")).toBe(true);
    expect(supportsContact(g, "email", "")).toBe(true);
  });
  it("rejects invented details", () => {
    expect(supportsContact(g, "email", "jane.rivera@gmail.com")).toBe(false);
    expect(supportsContact(g, "phone", "512-555-9999")).toBe(false);
    expect(supportsContact(g, "phone", "12345")).toBe(false);
    expect(supportsContact(g, "url", "linkedin.com/in/janer")).toBe(false);
    expect(supportsContact(g, "url", "x")).toBe(false);
  });
  it("does not join digits across separate numbers", () => {
    const two = buildGround(["room 5125 and then 550142"]);
    expect(supportsContact(two, "phone", "512-5550142")).toBe(false);
  });
});

describe("checkGroundedLine", () => {
  const base = buildGround([
    "Trained new hires on the espresso machine at Blue Bottle. Built a Python script for inventory.",
  ]);
  const args = { kind: "bullet" as const, names: base, words: base, budget: 0.3 };
  const reject = (line: string, extra = {}) => checkGroundedLine(line, { ...args, ...extra }).ok;

  it("accepts a same-facts reword", () => {
    expect(
      checkGroundedLine("Trained new hires on the espresso machine", {
        ...args,
        original: "trained new hires on the espresso machine",
      }),
    ).toEqual({ ok: true });
  });
  it("rejects empty, multi-line, markdown, markers, first person, too long", () => {
    expect(reject("")).toBe(false);
    expect(reject("a\nb")).toBe(false);
    expect(reject('"Trained new hires"')).toBe(false);
    expect(reject("- Trained new hires")).toBe(false);
    expect(reject("**Trained** new hires")).toBe(false);
    expect(reject("I trained new hires")).toBe(false);
    expect(reject("Trained new hires ".repeat(20))).toBe(false);
  });
  it("rejects an added number, name or overclaim", () => {
    expect(reject("Trained 40 new hires")).toBe(false);
    expect(reject("Trained new hires using Kubernetes")).toBe(false);
    expect(reject("Led and trained new hires")).toBe(false);
    expect(reject("Trained new hires for years")).toBe(false);
  });
  it("accepts a number or overclaim the material already has", () => {
    const m = buildGround(["Led 12 volunteers at the food bank"]);
    expect(
      checkGroundedLine("Led 12 volunteers at the food bank", {
        kind: "bullet",
        names: m,
        words: m,
        budget: 0.3,
      }).ok,
    ).toBe(true);
  });
  it("rejects too much novel wording", () => {
    expect(
      reject("Trained hires on espresso machinery, implementing quality benchmarks religiously"),
    ).toBe(false);
  });
  it("with an original, rejects dropped facts and long rewrites", () => {
    const m = buildGround(["Built a booking site with React for 40 clients"]);
    const a = { kind: "bullet" as const, names: m, words: m, budget: 0.3 };
    const original = "Built a booking site with React for 40 clients";
    expect(checkGroundedLine("Built a booking site with React", { ...a, original }).ok).toBe(false);
    expect(checkGroundedLine("Built a booking site for 40 clients", { ...a, original }).ok).toBe(
      false,
    );
    expect(
      checkGroundedLine("Built a booking site with React for 40 clients", { ...a, original }).ok,
    ).toBe(true);
    expect(
      checkGroundedLine(
        `${original} and then more and more and more and more and more and more and more and more and more and more`,
        {
          ...a,
          original,
        },
      ).ok,
    ).toBe(false);
  });
  it("limits summaries by length and sentences", () => {
    const m = buildGround(["Jane is a student who likes data."]);
    const a = { kind: "summary" as const, names: m, words: m, budget: 0.35 };
    expect(checkGroundedLine("Student who likes data.", a).ok).toBe(true);
    expect(checkGroundedLine("Student. Likes data. Student. Data.", a).ok).toBe(false);
    expect(checkGroundedLine(`Student ${"data ".repeat(120)}`, a).ok).toBe(false);
  });
  it("names come from names, wording from words", () => {
    const entry = buildGround(["Barista at Cafe"]);
    const all = buildGround(["Barista at Cafe. Dev at Shop using React."]);
    const a = { kind: "bullet" as const, names: entry, words: all, budget: 0.3 };
    expect(checkGroundedLine("Served customers at Cafe", a).ok).toBe(true);
    expect(checkGroundedLine("Served customers using React", a).ok).toBe(false);
  });
});
