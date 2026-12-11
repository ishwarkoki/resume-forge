import { describe, expect, it } from "vitest";
import { ResumeSchema, type Resume } from "../schema/resume.ts";
import {
  MAX_NOTE_QUESTIONS,
  addAnswerBullets,
  findVagueBullets,
  planNoteQuestions,
  unresolvedMissing,
} from "./gaps.ts";
import type { BuildExtraction, NoteQuestion } from "./types.ts";

const r = (o: Record<string, unknown>): Resume => ResumeSchema.parse(o);

describe("findVagueBullets", () => {
  it("flags weak openers and very short bullets", () => {
    const p = r({
      experience: [
        {
          role: "A",
          bullets: ["Helped with reports", "Built a data pipeline for sales", "Various tasks"],
        },
      ],
      projects: [{ name: "P", bullets: ["Worked on the app daily", "Made it", ""] }],
    });
    expect(findVagueBullets(p)).toEqual([
      "experience.0.bullets.0",
      "experience.0.bullets.2",
      "projects.0.bullets.0",
      "projects.0.bullets.1",
    ]);
  });
  it("is empty for a clean resume", () => {
    expect(
      findVagueBullets(
        r({ experience: [{ role: "A", bullets: ["Trained new hires on espresso"] }] }),
      ),
    ).toEqual([]);
  });
});

describe("planNoteQuestions", () => {
  const profile = r({
    experience: [
      { role: "Barista", company: "Cafe", dates: "", bullets: ["Trained new hires on espresso"] },
      { role: "Dev", company: "Shop", dates: "", bullets: [] },
      { role: "", company: "", dates: "", bullets: [] },
    ],
    projects: [{ name: "Dash", bullets: [] }],
    education: [{ school: "UT", degree: "BS", dates: "" }],
  });

  it("asks one missing-dates question per entry, in order, with note-N ids", () => {
    const qs = planNoteQuestions(profile);
    const dates = qs.filter((q) => q.path.endsWith(".dates"));
    expect(dates.map((q) => q.path)).toEqual([
      "experience.0.dates",
      "experience.1.dates",
      "education.0.dates",
    ]);
    expect(qs.map((q) => q.id)).toEqual(qs.map((_, i) => `note-${i + 1}`));
    expect(qs.filter((q) => q.kind === "missing").every((q) => !q.optional)).toBe(true);
    expect(qs.some((q) => q.path.startsWith("experience.2"))).toBe(false);
  });
  it("asks for missing name and email", () => {
    const paths = planNoteQuestions(r({})).map((q) => q.path);
    expect(paths).toEqual(["basics.name", "basics.email"]);
  });
  it("asks what the person did for entries without lines", () => {
    const qs = planNoteQuestions(profile).filter((q) => q.kind === "no_bullets");
    expect(qs.map((q) => q.path)).toEqual(["experience.1", "projects.0"]);
    expect(qs[0]?.q).toBe("What did you do as Dev at Shop? A few words is enough.");
    expect(qs[1]?.q).toContain("Dash");
  });
  it("puts model and unplaced questions after, max 2, never asking for a metric", () => {
    const qs = planNoteQuestions(r({ basics: { name: "A", email: "a@b.co" } }), {
      modelQuestions: [
        { id: "q1", q: "By what percentage did you grow sales?", why: "", keywords: [] },
        { id: "q2", q: "Where did you go to school?", why: "", keywords: [] },
        { id: "q3", q: "What city do you live in?", why: "", keywords: [] },
      ],
      unplaced: ["won a thing"],
    });
    expect(qs.map((q) => q.q)).toEqual([
      "Where did you go to school?",
      "What city do you live in?",
    ]);
    const only = planNoteQuestions(r({ basics: { name: "A", email: "a@b.co" } }), {
      unplaced: ["won a thing"],
    });
    expect(only[0]?.q).toBe(
      'Your notes say "won a thing". Where does it belong, and what did you do?',
    );
    expect(only[0]?.kind).toBe("model");
  });
  it("makes vague questions optional and last", () => {
    const qs = planNoteQuestions(
      r({
        basics: { name: "A", email: "a@b.co" },
        experience: [{ role: "A", company: "B", dates: "2020", bullets: ["Helped with reports"] }],
      }),
    );
    expect(qs).toHaveLength(1);
    expect(qs[0]).toMatchObject({
      kind: "vague",
      path: "experience.0.bullets.0",
      optional: true,
      q: "What changed because of this? Skip if you're not sure.",
    });
  });
  it("caps at 8 by default and respects max", () => {
    const many = r({
      experience: Array.from({ length: 6 }, (_, i) => ({
        role: `R${i}`,
        company: `C${i}`,
        bullets: [],
      })),
    });
    expect(planNoteQuestions(many)).toHaveLength(MAX_NOTE_QUESTIONS);
    expect(planNoteQuestions(many, { max: 3 })).toHaveLength(3);
  });
});

describe("unresolvedMissing", () => {
  const profile = r({
    experience: [
      { role: "A", company: "X", dates: "", bullets: ["Built things for users"] },
      { role: "B", company: "Y", dates: "", bullets: ["Built other things"] },
    ],
  });
  const questions = planNoteQuestions(profile);
  const ex: BuildExtraction = { profile, job: null, flags: [], questions, keywordQuestions: [] };

  it("returns unanswered missing questions", () => {
    expect(unresolvedMissing(ex, [], []).map((q) => q.path)).toEqual([
      "experience.0.dates",
      "experience.1.dates",
      "basics.name",
      "basics.email",
    ]);
  });
  it("excludes blanks, removed entries and filled fields", () => {
    const filled: BuildExtraction = {
      ...ex,
      profile: { ...profile, basics: { ...profile.basics, name: "Jane" } },
    };
    const out = unresolvedMissing(filled, ["experience.0.dates"], ["experience.1"]).map(
      (q) => q.path,
    );
    expect(out).toEqual(["basics.email"]);
  });
});

describe("addAnswerBullets", () => {
  const profile = r({
    experience: [{ role: "A", company: "B", bullets: [] }],
    projects: [{ name: "P", bullets: ["Existing"] }],
  });
  const q = (id: string, kind: NoteQuestion["kind"], path: string): NoteQuestion => ({
    id,
    kind,
    path,
    q: "",
    placeholder: "",
    optional: false,
  });

  it("turns answers into bullets in the user's words, one per line", () => {
    const out = addAnswerBullets(
      profile,
      [q("note-1", "no_bullets", "experience.0"), q("note-2", "no_bullets", "projects.0")],
      { "note-1": "- made coffee\n\nran the till", "note-2": "added tests" },
    );
    expect(out.experience[0]?.bullets).toEqual(["Made coffee", "Ran the till"]);
    expect(out.projects[0]?.bullets).toEqual(["Existing", "Added tests"]);
  });
  it("ignores blank answers, other kinds and missing entries", () => {
    const out = addAnswerBullets(
      profile,
      [
        q("note-1", "no_bullets", "experience.0"),
        q("note-2", "vague", "projects.0.bullets.0"),
        q("note-3", "no_bullets", "experience.7"),
        q("note-4", "no_bullets", "education.0"),
      ],
      { "note-1": "   ", "note-2": "extra", "note-3": "x", "note-4": "y" },
    );
    expect(out).toEqual(profile);
  });
});
