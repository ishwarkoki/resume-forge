import { z } from "zod";
import type { Job, Resume } from "../schema/resume.ts";

/* ---------- Facts: what a rewrite is never allowed to change ---------- */

export interface Facts {
  /** Numbers as written, lower-cased, without thousands separators ("$5m", "40%", "2020"). */
  numbers: Set<string>;
  /** Tools, acronyms, product and company names (lower-cased). */
  names: Set<string>;
}

const NUMBER_RE = /(?<![A-Za-z0-9.])\$?\d[\d,]*(?:\.\d+)?%?[kKmMbB]?(?![A-Za-z0-9])/g;

/** Plain words that are capitalised mid-line only by habit, never facts. */
const COMMON = new Set([
  "i",
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "by",
  "from",
  "via",
  "as",
  "per",
  "my",
  "our",
  "e.g",
  "i.e",
  "etc",
  "vs",
]);

const SENTENCE_START_AFTER = /[.!?:;|\u2014\u2013]$/;

function stripEdges(t: string): string {
  return t
    .replace(/^[("'[{]+/, "")
    .replace(/[)"'\]},;:!?]+$/, "")
    .replace(/\.+$/, "");
}

function nameTokens(text: string, includeSentenceStart: boolean): string[] {
  const out: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  let atStart = true;
  for (const raw of words) {
    const t = stripEdges(raw);
    const startedSentence = atStart;
    atStart = SENTENCE_START_AFTER.test(raw);
    if (!t || !/[A-Za-z]/.test(t)) continue;
    const lower = t.toLowerCase();
    if (COMMON.has(lower)) continue;
    const hasDigit = /\d/.test(t);
    const special = /[+#]$|\w\.\w|^\.\w|[+#]\w/.test(t);
    const acronym = /^[A-Z]{2,}s?$/.test(t);
    const camel = /^[A-Za-z]*[a-z][A-Z]\w*$/.test(t) || /^[A-Z][a-z]+[A-Z]\w*$/.test(t);
    if (hasDigit || special || acronym || camel) {
      out.push(lower);
      continue;
    }
    if (/^[A-Z][a-z]+$/.test(t) && (includeSentenceStart || !startedSentence)) {
      out.push(lower);
    }
  }
  return out;
}

function numberTokens(text: string): string[] {
  return (text.match(NUMBER_RE) ?? []).map((n) => n.replace(/,/g, "").toLowerCase());
}

/**
 * Facts in a line: numbers, and named things (acronyms, tokens like C++ or Node.js, camelCase
 * names, and capitalised words that don't merely start a sentence).
 */
export function extractFacts(text: string, includeSentenceStart = false): Facts {
  return {
    numbers: new Set(numberTokens(text)),
    names: new Set(nameTokens(text, includeSentenceStart)),
  };
}

export type RewriteCheck = { ok: true } | { ok: false; reason: string };

/**
 * Accepts a rewrite only if it is shorter, keeps every fact of the original, and adds none.
 * Deliberately conservative: "2M" -> "2 million" or "40%" -> "40 percent" are rejected.
 */
export function checkRewrite(original: string, rewritten: string): RewriteCheck {
  const before = original.trim();
  const after = rewritten.trim();
  if (!after) return { ok: false, reason: "Empty rewrite." };
  if (/^["'`\u201c\u2018]|["'`\u201d\u2019]$|^(?:[-*\u2022]|\d+[.)])\s|\*\*|\n/.test(after)) {
    return { ok: false, reason: "Contains quotes, markdown or bullet markers." };
  }
  if (after.length >= before.length) return { ok: false, reason: "Not shorter." };

  const need = extractFacts(before);
  const have = extractFacts(after, true);
  for (const n of need.numbers) {
    if (!have.numbers.has(n)) return { ok: false, reason: `Dropped the number ${n}.` };
  }
  for (const n of need.names) {
    if (!have.names.has(n)) return { ok: false, reason: `Dropped "${n}".` };
  }
  const allowed = extractFacts(before, true);
  for (const n of have.numbers) {
    if (!allowed.numbers.has(n)) return { ok: false, reason: `Added the number ${n}.` };
  }
  for (const n of extractFacts(after).names) {
    if (!allowed.names.has(n)) return { ok: false, reason: `Added "${n}".` };
  }
  return { ok: true };
}

/* ---------- Targets and edits ---------- */

export const TightenResponseSchema = z.object({
  edits: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
});
export type TightenResponse = z.infer<typeof TightenResponseSchema>;
export type TightenEdit = TightenResponse["edits"][number];

export interface TightenTarget {
  id: string;
  text: string;
  kind: "summary" | "bullet";
}

/** Lines the AI may shorten: the summary and every experience and project bullet. */
export function collectTightenTargets(resume: Resume): TightenTarget[] {
  const out: TightenTarget[] = [];
  if (resume.summary.trim())
    out.push({ id: "summary", text: resume.summary.trim(), kind: "summary" });
  resume.experience.forEach((e, i) => {
    e.bullets.forEach((b, j) => {
      if (b.trim())
        out.push({ id: `experience.${i}.bullets.${j}`, text: b.trim(), kind: "bullet" });
    });
  });
  resume.projects.forEach((p, i) => {
    p.bullets.forEach((b, j) => {
      if (b.trim()) out.push({ id: `projects.${i}.bullets.${j}`, text: b.trim(), kind: "bullet" });
    });
  });
  return out;
}

const BULLET_ID = /^(experience|projects)\.(\d+)\.bullets\.(\d+)$/;

/** Returns a new resume with the edits applied. Unknown ids are ignored; the input is untouched. */
export function applyTightenEdits(resume: Resume, edits: readonly TightenEdit[]): Resume {
  let next: Resume = resume;
  for (const edit of edits) {
    if (edit.id === "summary") {
      next = { ...next, summary: edit.text };
      continue;
    }
    const m = BULLET_ID.exec(edit.id);
    if (!m) continue;
    const section = m[1] === "experience" ? "experience" : "projects";
    const i = Number(m[2]);
    const j = Number(m[3]);
    const list = next[section];
    const entry = list[i];
    if (entry?.bullets[j] === undefined) continue;
    const bullets = entry.bullets.map((b, k) => (k === j ? edit.text : b));
    const updated = list.map((e, k) => (k === i ? { ...e, bullets } : e));
    next =
      section === "experience"
        ? { ...next, experience: updated as Resume["experience"] }
        : { ...next, projects: updated as Resume["projects"] };
  }
  return next;
}

/* ---------- Prompt ---------- */

export const TIGHTEN_SYSTEM = `You shorten resume lines so a resume fits on one page. Return ONLY JSON: {"edits":[{"id":"...","text":"..."}]}
Rules:
- Make each line shorter by cutting filler and weak verbs ("Responsible for building" -> "Built", "in order to" -> "to"). Meaning must stay identical.
- Keep EVERY number, percentage, tool, technology, employer, date and proper noun exactly as written. Do not convert units or spell numbers out (keep "2M", "40%").
- Add nothing: no new facts, metrics, tools, claims or adjectives. Never invent.
- Reorder words only if it makes the line shorter. Keep a resume style: strong past-tense verb first, no first person, no markdown, no quotes, no trailing bullet marker.
- Return ONLY the lines you actually shorten, using the same id. If a line cannot be made shorter without losing a fact, leave it out.
- Job keywords, if given, may be kept when already present, but must never be added.`;

export function buildTightenUser(targets: readonly TightenTarget[], job?: Job | null): string {
  const lines = JSON.stringify(targets.map((t) => ({ id: t.id, text: t.text })));
  const keywords = job ? [...job.must_have, ...job.nice_to_have].filter(Boolean) : [];
  return `LINES TO SHORTEN (JSON):\n${lines}${
    keywords.length > 0
      ? `\n\nJOB KEYWORDS (keep if already present, never add): ${keywords.join(", ")}`
      : ""
  }`;
}

export function tightenPrompt(
  targets: readonly TightenTarget[],
  job?: Job | null,
): { system: string; user: string } {
  return { system: TIGHTEN_SYSTEM, user: buildTightenUser(targets, job) };
}

export interface VettedEdit {
  id: string;
  before: string;
  after: string;
}

/**
 * Keeps only edits that target a real line and pass checkRewrite. Everything else (unknown ids,
 * duplicates, changed facts, not shorter) is counted as dropped, never shown to the user.
 */
export function vetTightenEdits(
  targets: readonly TightenTarget[],
  edits: readonly TightenEdit[],
): { accepted: VettedEdit[]; dropped: number } {
  const byId = new Map(targets.map((t) => [t.id, t.text]));
  const seen = new Set<string>();
  const accepted: VettedEdit[] = [];
  let dropped = 0;
  for (const edit of edits) {
    const before = byId.get(edit.id);
    if (before === undefined || seen.has(edit.id)) {
      dropped++;
      continue;
    }
    seen.add(edit.id);
    const after = edit.text.trim();
    if (checkRewrite(before, after).ok) accepted.push({ id: edit.id, before, after });
    else dropped++;
  }
  return { accepted, dropped };
}
