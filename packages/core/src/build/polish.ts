import { OVERCLAIM } from "../keywords/draft.ts";
import { keywordKeys, tokenize } from "../keywords/match.ts";
import { pruneBlankEntries } from "../schema/layout.ts";
import {
  CoverLetterSchema,
  type CoverLetter,
  type Job,
  type Question,
  type Resume,
} from "../schema/resume.ts";
import { extractFacts } from "../tighten/tighten.ts";
import {
  buildGround,
  checkGroundedLine,
  supportsName,
  type Ground,
  type GroundCheck,
} from "./ground.ts";
import { NOTES_MAX_CHARS } from "./notes.ts";
import { removeEntries, tidyLine } from "./paths.ts";
import type { EntryKey, FieldPath, NoteQuestion, PolishResponse } from "./types.ts";

export interface PolishTarget {
  id: FieldPath;
  kind: "summary" | "bullet";
  text: string;
  /** Where a bullet sits ("Barista at Blue Bottle"), for context only. */
  under: string;
}

const BULLET_BUDGET = 0.3;
const SUMMARY_BUDGET = 0.35;
const JOB_MAX_CHARS = 12_000;
const filled = (s: string): boolean => s.trim() !== "";
const BULLET_ID = /^(experience|projects)\.(\d+)\.bullets\.(\d+)$/;
const entryOf = (path: string): EntryKey => path.split(".").slice(0, 2).join(".");

const labelOf = (r: Resume, key: EntryKey): string => {
  const [section, n] = key.split(".");
  if (section === "experience") {
    const e = r.experience[Number(n)];
    return e ? [e.role, e.company].filter(filled).join(" at ") : "";
  }
  return section === "projects" ? (r.projects[Number(n)]?.name ?? "") : "";
};

/** The summary and every experience or project bullet the AI may reword. */
export function collectPolishTargets(
  profile: Resume,
  opts: { summary: boolean; removed: readonly EntryKey[] },
): PolishTarget[] {
  const out: PolishTarget[] = [];
  if (opts.summary && filled(profile.summary)) {
    out.push({ id: "summary", kind: "summary", text: profile.summary.trim(), under: "" });
  }
  for (const section of ["experience", "projects"] as const) {
    profile[section].forEach((e, i) => {
      const key = `${section}.${i}`;
      if (opts.removed.includes(key)) return;
      e.bullets.forEach((b, j) => {
        if (filled(b)) {
          out.push({
            id: `${key}.bullets.${j}`,
            kind: "bullet",
            text: b.trim(),
            under: labelOf(profile, key),
          });
        }
      });
    });
  }
  return out;
}

export interface PolishMaterial {
  /** Notes, answers and every reviewed fact: what plain wording may come from. */
  global: Ground;
  /** Per entry: what names and numbers in that entry's bullets may come from. */
  entries: ReadonlyMap<EntryKey, Ground>;
}

const allKeywordsSkipped = (q: Question, skipped: ReadonlySet<string>): boolean =>
  q.keywords.length > 0 && q.keywords.every((k) => skipped.has(k.toLowerCase()));

/** The only material the polish step may draw facts from, global and per entry. */
export function buildPolishMaterial(a: {
  notes: string;
  profile: Resume;
  questions: readonly NoteQuestion[];
  keywordQuestions: readonly Question[];
  answers: Readonly<Record<string, string>>;
  skippedKeywords: readonly string[];
}): PolishMaterial {
  const skipped = new Set(a.skippedKeywords.map((s) => s.toLowerCase()));
  const answer = (id: string): string => (a.answers[id] ?? "").trim();
  const answers = [
    ...a.questions.map((q) => answer(q.id)),
    ...a.keywordQuestions.filter((q) => !allKeywordsSkipped(q, skipped)).map((q) => answer(q.id)),
  ].filter(filled);

  const p = a.profile;
  const fields = (e: Record<string, unknown>): string[] =>
    Object.values(e).flatMap((v) =>
      typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x) => typeof x === "string") : [],
    );
  const entryParts = new Map<EntryKey, string[]>();
  p.experience.forEach((e, i) => entryParts.set(`experience.${i}`, fields(e)));
  p.projects.forEach((e, i) => entryParts.set(`projects.${i}`, fields(e)));
  p.education.forEach((e, i) => entryParts.set(`education.${i}`, fields(e)));
  for (const q of a.questions) {
    if (q.kind !== "no_bullets" && q.kind !== "vague") continue;
    const text = answer(q.id);
    if (text) entryParts.get(entryOf(q.path))?.push(text);
  }

  const reviewed = [
    p.summary,
    p.basics.name,
    p.basics.location,
    ...p.skills.flatMap((s) => [s.category, ...s.items]),
    ...p.certifications,
    ...[...entryParts.values()].flat(),
  ];
  const entries = new Map<EntryKey, Ground>();
  for (const [key, parts] of entryParts) entries.set(key, buildGround(parts));
  return { global: buildGround([a.notes, ...answers, ...reviewed]), entries };
}

export const POLISH_SYSTEM = `You polish resume lines written from a person's own notes. Return ONLY JSON:
{"edits":[{"id":"...","text":"..."}],"summary":"","skills":[{"category":"","items":["..."]}],"cover_letter":null}
Rules:
- Reword each LINE by its id. Keep every number, name and tool exactly as written. Add nothing: no metrics, scale, outcomes, tools, employers, titles, dates or seniority, and no words like "led", "improved", "production", "expert" or "years" unless that line or the ANSWERS say it.
- Start with a past-tense verb (present tense for a current role). No first person. One line of at most 200 characters, no markdown, no quotes. Leave a line out of "edits" when you cannot improve it.
- "summary": only when want_summary is true. Two sentences built only from FACTS. No years of experience unless stated. Otherwise "".
- "skills": group only skills named in NOTES or ANSWERS. Never add one.
- With a JOB: use a job keyword's exact spelling only where the line or an answer already shows it. Never mention anything in skipped_keywords. Write "cover_letter" as {"date":"","recipient":{"name":"","title":"","company":""},"salutation":"Dear Hiring Manager,","paragraphs":["3 short paragraphs, 2 proof points taken from FACTS"],"closing":"Sincerely,"}. Without a JOB, "cover_letter" is null.
- The user message is JSON: {lines:[{id,text,under}], facts:{roles,projects,education}, notes, answers, job?, job_description?, skipped_keywords, want_summary}. FACTS are context only: never edit or restate them as new claims.
Plain text only.`;

export function polishPrompt(a: {
  targets: readonly PolishTarget[];
  profile: Resume;
  notes: string;
  answers: readonly { question: string; answer: string }[];
  job: Job | null;
  jobText: string;
  skippedKeywords: readonly string[];
  summary: boolean;
}): { system: string; user: string } {
  const p = a.profile;
  const payload: Record<string, unknown> = {
    lines: a.targets.map((t) => ({ id: t.id, text: t.text, under: t.under })),
    facts: {
      roles: p.experience
        .map((e) =>
          [[e.role, e.company].filter(filled).join(" at "), e.dates].filter(filled).join(", "),
        )
        .filter(filled),
      projects: p.projects.map((e) => [e.name, e.tech].filter(filled).join(", ")).filter(filled),
      education: p.education
        .map((e) => [e.degree, e.school].filter(filled).join(", "))
        .filter(filled),
    },
    notes: a.notes.trim().slice(0, NOTES_MAX_CHARS),
    answers: a.answers,
    skipped_keywords: a.skippedKeywords,
    want_summary: a.summary,
  };
  if (a.job) {
    payload.job = a.job;
    payload.job_description = a.jobText.trim().slice(0, JOB_MAX_CHARS);
  }
  return { system: POLISH_SYSTEM, user: JSON.stringify(payload) };
}

/** A reworded line passes only if it could have been written from this entry's own material. */
export function checkPolishedLine(
  t: PolishTarget,
  polished: string,
  m: PolishMaterial,
): GroundCheck {
  if (t.kind === "summary") {
    return checkGroundedLine(polished, {
      kind: "summary",
      names: m.global,
      words: m.global,
      original: t.text,
      budget: SUMMARY_BUDGET,
    });
  }
  return checkGroundedLine(polished, {
    kind: "bullet",
    names: m.entries.get(entryOf(t.id)) ?? m.global,
    words: m.global,
    original: t.text,
    budget: BULLET_BUDGET,
  });
}

const skipKeys = (skipped: readonly string[]): Set<string> =>
  new Set(skipped.flatMap((s) => [...keywordKeys(s)]));

/** Skill groups from the model, minus any item the material does not name or the user skipped. */
export function vetSkills(
  groups: PolishResponse["skills"],
  m: PolishMaterial,
  skipped: readonly string[],
): { skills: Resume["skills"]; dropped: number } {
  const blocked = skipKeys(skipped);
  const seen = new Set<string>();
  let dropped = 0;
  const skills: Resume["skills"] = [];
  for (const g of groups) {
    const items: string[] = [];
    for (const raw of g.items) {
      const item = raw.trim();
      if (!item) continue;
      const key = item.toLowerCase();
      const isSkipped = [...keywordKeys(item)].some((k) => blocked.has(k));
      if (isSkipped || !supportsName(m.global, item)) dropped++;
      else if (!seen.has(key)) {
        seen.add(key);
        items.push(item);
      }
    }
    const category = g.category.trim();
    if (items.length > 0) {
      skills.push({ category: category.length > 40 ? "" : category, items });
    }
  }
  return { skills, dropped };
}

const NUMBERS_IN_LINE = (s: string): Set<string> => extractFacts(s, true).numbers;

/**
 * A cover letter keeps only paragraphs whose names and numbers come from the material (or the
 * job's company and title) and that claim no outcome or rank the material lacks.
 */
export function vetCoverLetter(
  l: CoverLetter | null,
  m: PolishMaterial,
  job: Job,
  jobText: string,
): { letter: CoverLetter; dropped: number } {
  if (!l) return { letter: CoverLetterSchema.parse({}), dropped: 0 };
  const g = buildGround([m.global.text, job.company, job.title]);
  const jobLower = jobText.toLowerCase();
  let dropped = 0;
  const paragraphs: string[] = [];
  for (const raw of l.paragraphs) {
    const p = raw.trim();
    if (!p) continue;
    const numbersOk = [...NUMBERS_IN_LINE(p)].every((n) => g.facts.numbers.has(n));
    const namesOk = [...extractFacts(p).names].every(
      (n) => g.facts.names.has(n) || tokenize(n).every((t) => g.words.has(t)),
    );
    const claimsOk = tokenize(p, false).every((t) => !OVERCLAIM.has(t) || g.words.has(t));
    if (numbersOk && namesOk && claimsOk) paragraphs.push(p);
    else dropped++;
  }
  const inJob = (s: string): string =>
    filled(s) && jobLower.includes(s.trim().toLowerCase()) ? s.trim() : "";
  const closing = l.closing.trim();
  const letter: CoverLetter = {
    date: "",
    recipient: {
      name: inJob(l.recipient.name),
      title: inJob(l.recipient.title),
      company: l.recipient.company.trim() === job.company.trim() ? job.company.trim() : "",
    },
    salutation: filled(l.salutation) ? l.salutation.trim() : "Dear Hiring Manager,",
    paragraphs,
    closing: closing && closing.length <= 30 && !/\d/.test(closing) ? closing : "Sincerely,",
  };
  return { letter, dropped };
}

export interface PolishOutcome {
  resume: Resume;
  coverLetter: CoverLetter | null; // null when no JD
  drafted: number;
  /** Lines the AI reworded but that failed a check, kept in the user's own words. */
  kept: number;
  summary: "polished" | "kept" | "none";
  skillsDropped: number;
  letter: "drafted" | "partial" | "empty" | "none";
  rejected: { id: string; reason: string }[];
}

const tidyBullets = (bullets: readonly string[]): string[] => bullets.map(tidyLine).filter(filled);

/**
 * Applies the model's reply with every line checked. Role, company, dates, school and degree are
 * never touched. A line that fails keeps the reviewed wording. Never throws.
 */
export function finishPolish(a: {
  profile: Resume;
  targets: readonly PolishTarget[];
  response: PolishResponse | null;
  material: PolishMaterial;
  job: Job | null;
  jobText: string;
  removed: readonly EntryKey[];
  skippedKeywords: readonly string[];
}): PolishOutcome {
  const res = a.response;
  const rejected: PolishOutcome["rejected"] = [];
  let drafted = 0;
  let kept = 0;

  const counts = new Map<string, number>();
  for (const e of res?.edits ?? []) counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
  const edits = new Map<string, string>();
  for (const e of res?.edits ?? []) {
    if (counts.get(e.id) === 1) edits.set(e.id, e.text);
    else if (!rejected.some((r) => r.id === e.id)) {
      rejected.push({ id: e.id, reason: "The AI sent two versions of this line." });
    }
  }

  const accepted = new Map<string, string>();
  for (const t of a.targets) {
    if (t.kind !== "bullet" || !BULLET_ID.test(t.id) || a.removed.includes(entryOf(t.id))) continue;
    const text = edits.get(t.id);
    if (text === undefined) {
      if (counts.has(t.id)) kept++;
      continue;
    }
    const check = checkPolishedLine(t, text, a.material);
    if (check.ok && filled(text)) {
      accepted.set(t.id, tidyLine(text));
      drafted++;
    } else {
      kept++;
      rejected.push({ id: t.id, reason: check.ok ? "Empty line." : check.reason });
    }
  }

  const apply = <T extends { bullets: string[] }>(
    section: "experience" | "projects",
    list: T[],
  ): T[] =>
    list.map((e, i) => ({
      ...e,
      bullets: tidyBullets(
        e.bullets.map((b, j) => accepted.get(`${section}.${i}.bullets.${j}`) ?? b),
      ),
    }));

  let summary = a.profile.summary.trim();
  let summaryOutcome: PolishOutcome["summary"] = filled(summary) ? "kept" : "none";
  const proposed = res?.summary.trim() ?? "";
  if (proposed) {
    const target = a.targets.find((t) => t.kind === "summary");
    const check = target
      ? checkPolishedLine(target, proposed, a.material)
      : checkGroundedLine(proposed, {
          kind: "summary",
          names: a.material.global,
          words: a.material.global,
          budget: SUMMARY_BUDGET,
        });
    if (check.ok && (target || !filled(summary))) {
      summary = tidyLine(proposed);
      summaryOutcome = "polished";
    } else if (!check.ok) {
      rejected.push({ id: "summary", reason: check.reason });
    }
  }

  const vetted = res ? vetSkills(res.skills, a.material, a.skippedKeywords) : null;
  let skills = a.profile.skills;
  if (vetted && vetted.skills.length > 0) {
    // The user's own skills are never lost: anything the model left out goes in "Other".
    const have = new Set(vetted.skills.flatMap((g) => g.items.map((i) => i.toLowerCase())));
    const missing = a.profile.skills
      .flatMap((g) => g.items)
      .map((i) => i.trim())
      .filter((i) => filled(i) && !have.has(i.toLowerCase()));
    skills =
      missing.length > 0
        ? [...vetted.skills, { category: "Other", items: missing }]
        : vetted.skills;
  }

  let coverLetter: CoverLetter | null = null;
  let letter: PolishOutcome["letter"] = "none";
  if (a.job) {
    const v = vetCoverLetter(res?.cover_letter ?? null, a.material, a.job, a.jobText);
    coverLetter = v.letter;
    letter = v.letter.paragraphs.length === 0 ? "empty" : v.dropped > 0 ? "partial" : "drafted";
  }

  const built: Resume = {
    ...a.profile,
    summary,
    skills,
    experience: apply("experience", a.profile.experience),
    projects: apply("projects", a.profile.projects),
  };
  return {
    resume: pruneBlankEntries(removeEntries(built, a.removed)),
    coverLetter,
    drafted,
    kept,
    summary: summaryOutcome,
    skillsDropped: vetted?.dropped ?? 0,
    letter,
    rejected,
  };
}
