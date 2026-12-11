import type { Question, Resume } from "../schema/resume.ts";
import { getField, setField, tidyLine } from "./paths.ts";
import type { BuildExtraction, FieldPath, NoteQuestion } from "./types.ts";

export const MAX_NOTE_QUESTIONS = 8;
const MAX_MODEL_QUESTIONS = 2;
const VAGUE_START = /^(?:helped with|worked on|responsible for|assisted|various)\b/i;
const MIN_WORDS = 4;
/** The app never asks for a number: a metric must come from the person, unprompted. */
const METRIC_ASK =
  /\b(?:metrics?|percent(?:age)?|how (?:many|much)|quantif\w*|measur\w*|numbers?|%)\b/i;

const filled = (s: string): boolean => s.trim() !== "";

/** Bullets that say little ("helped with reports", under four words). */
export function findVagueBullets(profile: Resume): FieldPath[] {
  const out: FieldPath[] = [];
  for (const section of ["experience", "projects"] as const) {
    profile[section].forEach((e, i) => {
      e.bullets.forEach((b, j) => {
        const t = b.trim();
        if (!t) return;
        if (VAGUE_START.test(t) || t.split(/\s+/).length < MIN_WORDS) {
          out.push(`${section}.${i}.bullets.${j}`);
        }
      });
    });
  }
  return out;
}

type Draft = Omit<NoteQuestion, "id">;

/**
 * What to ask about the extracted notes, at most `max`: empty fact fields first, then entries
 * without lines, the model's own questions, and last the optional "what changed" prompts.
 */
export function planNoteQuestions(
  profile: Resume,
  opts: {
    modelQuestions?: readonly Question[];
    unplaced?: readonly string[];
    max?: number;
  } = {},
): NoteQuestion[] {
  const drafts: Draft[] = [];
  const missing = (path: string, q: string, placeholder: string): void => {
    drafts.push({ kind: "missing", path, q, placeholder, optional: false });
  };

  profile.experience.forEach((e, i) => {
    const used = [e.role, e.company, e.location, e.dates, ...e.bullets].some(filled);
    if (!used) return;
    const who = [e.role, e.company].filter(filled).join(" at ") || "this job";
    if (!filled(e.role))
      missing(
        `experience.${i}.role`,
        `What was your role at ${e.company || "this place"}?`,
        "Add role",
      );
    if (!filled(e.company))
      missing(
        `experience.${i}.company`,
        `Where did you work as ${e.role || "this role"}?`,
        "Add company",
      );
    if (!filled(e.dates)) {
      missing(`experience.${i}.dates`, `When was ${who}? Only add dates you know.`, "Add dates");
    }
  });
  profile.education.forEach((e, i) => {
    if (![e.school, e.degree, e.location, e.dates, e.details].some(filled)) return;
    if (!filled(e.school)) missing(`education.${i}.school`, "Which school was this?", "Add school");
    if (!filled(e.dates)) {
      missing(
        `education.${i}.dates`,
        `When did you study${e.school ? ` at ${e.school}` : ""}? Only add dates you know.`,
        "Add dates",
      );
    }
  });
  if (!filled(profile.basics.name))
    missing("basics.name", "What name goes at the top?", "Add your name");
  if (!filled(profile.basics.email))
    missing("basics.email", "What email should employers use?", "Add email");

  profile.experience.forEach((e, i) => {
    const used = [e.role, e.company, e.location, e.dates].some(filled);
    if (!used || e.bullets.some(filled)) return;
    const who = [e.role, e.company].filter(filled).join(" at ");
    drafts.push({
      kind: "no_bullets",
      path: `experience.${i}`,
      q: `What did you do${who ? ` as ${who}` : ""}? A few words is enough.`,
      placeholder: "",
      optional: false,
    });
  });
  profile.projects.forEach((p, i) => {
    const used = [p.name, p.tech, p.dates, p.link].some(filled);
    if (!used || p.bullets.some(filled)) return;
    drafts.push({
      kind: "no_bullets",
      path: `projects.${i}`,
      q: `What did you do${p.name ? ` on ${p.name}` : ""}? A few words is enough.`,
      placeholder: "",
      optional: false,
    });
  });

  const modelAsks = [
    ...(opts.modelQuestions ?? []).map((q) => q.q.trim()).filter((q) => q && !METRIC_ASK.test(q)),
    ...(opts.unplaced ?? [])
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `Your notes say "${l}". Where does it belong, and what did you do?`),
  ].slice(0, MAX_MODEL_QUESTIONS);
  for (const q of modelAsks)
    drafts.push({ kind: "model", path: "", q, placeholder: "", optional: false });

  for (const path of findVagueBullets(profile)) {
    drafts.push({
      kind: "vague",
      path,
      q: "What changed because of this? Skip if you're not sure.",
      placeholder: "",
      optional: true,
    });
  }

  return drafts
    .slice(0, opts.max ?? MAX_NOTE_QUESTIONS)
    .map((d, i) => ({ ...d, id: `note-${i + 1}` }));
}

const entryOf = (path: string): string => path.split(".").slice(0, 2).join(".");

/** "missing" questions still unanswered: field empty, not left blank on purpose, entry kept. */
export function unresolvedMissing(
  ex: BuildExtraction,
  blanks: readonly string[],
  removed: readonly string[],
): NoteQuestion[] {
  return ex.questions.filter(
    (q) =>
      q.kind === "missing" &&
      !blanks.includes(q.path) &&
      !removed.includes(entryOf(q.path)) &&
      !filled(getField(ex.profile, q.path) ?? ""),
  );
}

/** The answer to a "no lines" question becomes that entry's bullets, in the user's own words. */
export function addAnswerBullets(
  profile: Resume,
  questions: readonly NoteQuestion[],
  answers: Readonly<Record<string, string>>,
): Resume {
  let next = profile;
  for (const q of questions) {
    if (q.kind !== "no_bullets") continue;
    const lines = (answers[q.id] ?? "").split(/\r?\n/).map(tidyLine).filter(filled);
    const [section, n] = q.path.split(".");
    for (const line of lines) {
      const entry =
        section === "experience"
          ? next.experience[Number(n)]
          : section === "projects"
            ? next.projects[Number(n)]
            : undefined;
      if (entry) next = setField(next, `${q.path}.bullets.${entry.bullets.length}`, line);
    }
  }
  return next;
}
