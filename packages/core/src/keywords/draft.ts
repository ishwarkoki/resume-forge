import { z } from "zod";
import type { Job, Resume } from "../schema/resume.ts";
import { extractFacts } from "../tighten/tighten.ts";
import type { EvidenceItem } from "./evidence.ts";
import { containsKeyword, keywordKeys, tokenize } from "./match.ts";

/* ---------- Where a drafted line goes ---------- */

export type DraftTarget =
  | { kind: "rewrite"; section: "experience" | "projects"; entry: number; bullet: number }
  | { kind: "add_bullet"; section: "experience" | "projects"; entry: number }
  | { kind: "add_skill" };

export interface Placement {
  /** Stable id for a select option, e.g. "experience.0". */
  id: string;
  label: string;
  section: "experience" | "projects";
  entry: number;
}

/** Every role and project a new bullet could honestly be attached to. */
export function listPlacements(resume: Resume): Placement[] {
  const out: Placement[] = [];
  resume.experience.forEach((e, i) => {
    const label = [e.role, e.company].filter((s) => s.trim()).join(" at ");
    if (label) out.push({ id: `experience.${i}`, label, section: "experience", entry: i });
  });
  resume.projects.forEach((p, i) => {
    if (p.name.trim()) {
      out.push({ id: `projects.${i}`, label: p.name, section: "projects", entry: i });
    }
  });
  return out;
}

function entryText(resume: Resume, p: Placement): string {
  if (p.section === "experience") {
    const e = resume.experience[p.entry];
    return e ? [e.role, e.company, ...e.bullets].join(" ") : "";
  }
  const e = resume.projects[p.entry];
  return e ? [e.name, e.tech, ...e.bullets].join(" ") : "";
}

/** The role or project whose own words overlap most with `text`; the first role when none do. */
export function guessPlacement(resume: Resume, text: string): Placement | null {
  const places = listPlacements(resume);
  const want = new Set(tokenize(text, false).filter((t) => t.length >= 3));
  let best: { p: Placement; score: number } | null = null;
  for (const p of places) {
    const have = new Set(tokenize(entryText(resume, p), false));
    let score = 0;
    for (const t of want) if (have.has(t)) score++;
    if (!best || score > best.score) best = { p, score };
  }
  return best?.p ?? null;
}

export interface EvidencePlan {
  target: DraftTarget;
  /** The line being reworded (rewrite) or null (a new bullet). */
  original: string | null;
  /** The evidence lines the draft may rely on. */
  sources: string[];
  /** Role / project the bullet belongs to, for names the draft may repeat. */
  context: string;
}

/**
 * Chooses where an evidence-based draft goes: reword the resume bullet that already shows the
 * skill, otherwise add a bullet to the role or project the evidence belongs to. Null when the
 * resume has nowhere honest to put it.
 */
export function planEvidenceDraft(
  resume: Resume,
  evidence: readonly EvidenceItem[],
): EvidencePlan | null {
  const top = evidence[0];
  if (!top) return null;
  const sources = evidence.map((e) => e.text);
  const line = top.line;
  if (
    line?.bullet &&
    line.entry !== undefined &&
    (line.section === "experience" || line.section === "projects")
  ) {
    const bullet = Number(line.id.split(".").pop());
    return {
      target: { kind: "rewrite", section: line.section, entry: line.entry, bullet },
      original: line.text,
      sources,
      context: contextOf(resume, line.section, line.entry),
    };
  }
  const place = guessPlacement(resume, sources.join(" "));
  if (!place) return null;
  return {
    target: { kind: "add_bullet", section: place.section, entry: place.entry },
    original: null,
    sources,
    context: contextOf(resume, place.section, place.entry),
  };
}

function contextOf(resume: Resume, section: "experience" | "projects", entry: number): string {
  if (section === "experience") {
    const e = resume.experience[entry];
    return e ? `${e.role} ${e.company}` : "";
  }
  const p = resume.projects[entry];
  return p ? `${p.name} ${p.tech}` : "";
}

/** Returns a new resume with the drafted line in place; null when the target no longer exists. */
export function applyKeywordDraft(
  resume: Resume,
  target: DraftTarget,
  text: string,
  keyword: string,
): Resume | null {
  const line = text.trim();
  if (target.kind === "add_skill") {
    const name = keyword.trim();
    if (!name) return null;
    const groups = resume.skills;
    const i = groups.findIndex((g) => /^(?:other|additional|more)/i.test(g.category.trim()));
    const skills =
      i >= 0
        ? groups.map((g, k) => (k === i ? { ...g, items: [...g.items, name] } : g))
        : [...groups, { category: "Other", items: [name] }];
    return { ...resume, skills };
  }
  if (!line) return null;
  const { section, entry } = target;
  const list = resume[section];
  const e = list[entry];
  if (!e) return null;
  let bullets: string[];
  if (target.kind === "rewrite") {
    if (e.bullets[target.bullet] === undefined) return null;
    bullets = e.bullets.map((b, k) => (k === target.bullet ? line : b));
  } else {
    bullets = [...e.bullets, line];
  }
  const updated = list.map((x, k) => (k === entry ? { ...x, bullets } : x));
  return section === "experience"
    ? { ...resume, experience: updated as Resume["experience"] }
    : { ...resume, projects: updated as Resume["projects"] };
}

/* ---------- Gate: when AI may draft at all ---------- */

export interface DraftRequest {
  mode: "evidence" | "note";
  evidence: readonly EvidenceItem[];
  note: string;
  /** The user ticked "I have real experience with this". */
  attested: boolean;
}

const MIN_NOTE_WORDS = 3;

/** Why the AI must not draft yet (null = allowed). The only door to the model for keywords. */
export function draftBlockedReason(req: DraftRequest): string | null {
  if (req.mode === "evidence") {
    return req.evidence.length === 0
      ? "Nothing in your resume or profile supports this keyword, so there is nothing to draft from."
      : null;
  }
  if (!req.attested) return "Confirm that you have real experience with this first.";
  if (req.note.trim().split(/\s+/).filter(Boolean).length < MIN_NOTE_WORDS) {
    return "Describe what you actually did in a few words.";
  }
  return null;
}

/* ---------- Prompt and schema ---------- */

export const KeywordDraftSchema = z.object({ text: z.string() });
export type KeywordDraft = z.infer<typeof KeywordDraftSchema>;

export const KEYWORD_DRAFT_SYSTEM = `You write ONE resume bullet that shows a job keyword the person truly has. Return ONLY JSON: {"text":"..."}
Rules:
- Use ONLY the facts in SOURCE. Do not add numbers, metrics, employers, dates, tools, technologies, scale, outcomes or responsibilities that SOURCE does not state.
- The bullet must contain the keyword spelled exactly as given.
- If SOURCE does not truly support the keyword, return {"text":""}.
- When REWORD is given, keep every fact of that line and only change the wording so the keyword appears.
- Resume style: strong past-tense verb first, no first person ("I", "my", "we"), no markdown, no quotes, no bullet marker, a single line under 220 characters.`;

export function keywordDraftPrompt(a: {
  keyword: string;
  job: Pick<Job, "title" | "company">;
  /** The only facts the draft may rely on (evidence lines or the user's own note). */
  sources: readonly string[];
  /** A line to reword instead of writing a new one. */
  original?: string | null | undefined;
  context?: string | undefined;
}): { system: string; user: string } {
  const parts = [
    `KEYWORD: ${a.keyword}`,
    `JOB: ${a.job.title}${a.job.company ? ` at ${a.job.company}` : ""}`,
    `SOURCE (the only facts you may use):\n${a.sources.map((s) => `- ${s}`).join("\n")}`,
  ];
  if (a.original) parts.push(`REWORD: ${a.original}`);
  if (a.context?.trim()) parts.push(`THE BULLET WILL SIT UNDER: ${a.context.trim()}`);
  return { system: KEYWORD_DRAFT_SYSTEM, user: parts.join("\n\n") };
}

/* ---------- The truthfulness guard ---------- */

export type KeywordDraftCheck = { ok: true } | { ok: false; reason: string };

/** Words that state an outcome, a rank or a scale: never allowed unless the sources say them. */
export const OVERCLAIM = new Set(
  [
    "expert",
    "expertise",
    "extensive",
    "extensively",
    "production",
    "enterprise",
    "led",
    "lead",
    "leading",
    "managed",
    "mentored",
    "architected",
    "years",
    "senior",
    "certified",
    "award",
    "awarded",
    "million",
    "billion",
    "thousands",
    "hundreds",
    "reduced",
    "increased",
    "improved",
    "boosted",
    "saved",
    "accelerated",
    "optimized",
    "optimised",
    "significantly",
    "highly",
    "mission-critical",
    "world-class",
  ].flatMap((w) => tokenize(w)),
);

/** Neutral verbs and glue a polished bullet may add without adding a claim. */
export const GLUE = new Set(
  [
    "built",
    "build",
    "developed",
    "designed",
    "implemented",
    "created",
    "used",
    "applied",
    "worked",
    "wrote",
    "configured",
    "processed",
    "analyzed",
    "analysed",
    "queried",
    "scripted",
    "prototyped",
    "explored",
    "practiced",
    "tested",
    "ran",
    "supported",
    "contributed",
    "maintained",
    "that",
    "this",
    "which",
    "their",
    "into",
    "over",
    "while",
    "across",
    "within",
    "such",
    "also",
    "each",
    "based",
    "through",
    "both",
    "other",
    "more",
    "when",
    "using",
    "hands-on",
    "project",
    "work",
    "data",
  ].flatMap((w) => tokenize(w)),
);

const MAX_LEN = 240;
const FIRST_PERSON = /\b(?:i|my|me|we|our)\b/i;

/**
 * Accepts a drafted bullet only if it could have been written from the sources alone:
 * one clean line, contains the keyword, no number or named thing the sources lack, no outcome or
 * rank claims the sources lack, and only a small amount of wording that is not in the sources.
 * When `original` is given (a reword) every fact of it must survive too.
 */
export function checkKeywordDraft(a: {
  keyword: string;
  draft: string;
  sources: readonly string[];
  original?: string | null | undefined;
  /** Role or project the bullet sits under: names in it are fair to repeat. */
  context?: string | undefined;
}): KeywordDraftCheck {
  const draft = a.draft.trim();
  if (!draft) return { ok: false, reason: "The model had nothing truthful to write." };
  if (draft.includes("\n")) return { ok: false, reason: "Spans several lines." };
  if (/^["'`“‘]|["'`”’]$|^(?:[-*•]|\d+[.)])\s|\*\*/.test(draft)) {
    return { ok: false, reason: "Contains quotes, markdown or bullet markers." };
  }
  if (draft.length > MAX_LEN) return { ok: false, reason: "Too long." };
  if (FIRST_PERSON.test(draft)) return { ok: false, reason: "Uses the first person." };
  if (!containsKeyword(draft, a.keyword)) {
    return { ok: false, reason: `Does not include "${a.keyword}".` };
  }

  const original = a.original?.trim() ?? "";
  if (original && draft.length > original.length * 1.35 + 30) {
    return { ok: false, reason: "Too long for a reword." };
  }
  const material = [...a.sources, original, a.context ?? "", a.keyword].join("\n");
  const known = extractFacts(material, true);
  const allowedWords = new Set([...tokenize(material), ...keywordKeys(a.keyword)]);

  const have = extractFacts(draft, true);
  for (const n of have.numbers) {
    if (!known.numbers.has(n)) return { ok: false, reason: `Added the number ${n}.` };
  }
  for (const n of extractFacts(draft).names) {
    const stems = tokenize(n);
    if (!known.names.has(n) && !stems.every((t) => allowedWords.has(t))) {
      return { ok: false, reason: `Added "${n}".` };
    }
  }
  if (original) {
    const need = extractFacts(original);
    for (const n of need.numbers) {
      if (!have.numbers.has(n)) return { ok: false, reason: `Dropped the number ${n}.` };
    }
    for (const n of need.names) {
      if (!have.names.has(n)) return { ok: false, reason: `Dropped "${n}".` };
    }
  }

  const every = tokenize(draft, false);
  const words = every.filter((t) => t.length >= 4);
  const overclaims = every.filter((t) => OVERCLAIM.has(t) && !allowedWords.has(t));
  if (overclaims.length > 0) {
    return { ok: false, reason: `Claims "${overclaims[0]}", which your material does not say.` };
  }
  const novel = words.filter((t) => !allowedWords.has(t) && !GLUE.has(t));
  const budget = Math.max(2, Math.floor(words.length * 0.3));
  if (novel.length > budget) {
    return {
      ok: false,
      reason: `Adds wording beyond your material: ${novel.slice(0, 3).join(", ")}.`,
    };
  }
  return { ok: true };
}
