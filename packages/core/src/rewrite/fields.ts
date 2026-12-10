import { SECTION_IDS, SECTION_TITLES, type SectionId } from "../schema/layout.ts";
import type { Resume } from "../schema/resume.ts";

/** fact = dates, employer, school, degree and the like: navigable only, never AI-rewritten. */
export type FieldKind = "summary" | "bullet" | "fact";

export interface FieldCandidate {
  /** react-hook-form field name of the control, e.g. "experience.0.bullets". */
  fieldId: string;
  /** For kind "bullet": zero-based line index inside that multi-line bullets field. */
  line?: number;
  /** The original (unsimplified) field or bullet text. */
  text: string;
  kind: FieldKind;
  section: SectionId;
}

const filled = (s: string): boolean => s.trim() !== "";

/**
 * Every editable string that can appear in the PDF. Indexes are the ORIGINAL array indexes, so
 * blank entries (which the PDF prunes) are skipped without shifting the ones after them.
 */
export function buildFieldIndex(resume: Resume): FieldCandidate[] {
  const out: FieldCandidate[] = [];
  const fact = (fieldId: string, text: string, section: SectionId): void => {
    if (filled(text)) out.push({ fieldId, text, kind: "fact", section });
  };
  const bullets = (fieldId: string, list: readonly string[], section: SectionId): void => {
    list.forEach((text, line) => {
      if (filled(text)) out.push({ fieldId, line, text, kind: "bullet", section });
    });
  };

  if (filled(resume.summary)) {
    out.push({ fieldId: "summary", text: resume.summary, kind: "summary", section: "summary" });
  }
  resume.skills.forEach((s, i) => {
    const items = s.items.map((x) => x.trim()).filter(Boolean);
    if (items.length === 0) return;
    const cat = s.category.trim();
    fact(`skills.${i}.items`, cat ? `${cat}: ${items.join(", ")}` : items.join(", "), "skills");
  });
  resume.experience.forEach((e, i) => {
    fact(`experience.${i}.role`, e.role, "experience");
    fact(`experience.${i}.company`, e.company, "experience");
    fact(`experience.${i}.location`, e.location, "experience");
    fact(`experience.${i}.dates`, e.dates, "experience");
    bullets(`experience.${i}.bullets`, e.bullets, "experience");
  });
  resume.projects.forEach((p, i) => {
    fact(`projects.${i}.name`, p.name, "projects");
    fact(`projects.${i}.tech`, p.tech, "projects");
    fact(`projects.${i}.dates`, p.dates, "projects");
    fact(`projects.${i}.link`, p.link, "projects");
    bullets(`projects.${i}.bullets`, p.bullets, "projects");
  });
  resume.education.forEach((e, i) => {
    fact(`education.${i}.school`, e.school, "education");
    fact(`education.${i}.degree`, e.degree, "education");
    fact(`education.${i}.location`, e.location, "education");
    fact(`education.${i}.dates`, e.dates, "education");
    fact(`education.${i}.details`, e.details, "education");
  });
  resume.certifications.forEach((c, i) => {
    fact(`certifications.${i}`, c, "certifications");
  });
  return out;
}

/* ---------- Normalisation ---------- */

const SMART: Readonly<Record<string, string>> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "–": "-",
  "—": "-",
  "−": "-",
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "―": "-",
  "…": "...",
  "→": "->",
  "←": "<-",
  "≥": ">=",
  "≤": "<=",
  "∕": "/",
};

const SMART_RE = new RegExp(`[${Object.keys(SMART).join("")}]`, "g");
const SPACE_RE = new RegExp("[\\u00a0\\u2009\\u200a\\u202f]", "g");
const MARKS_RE = new RegExp("[\\u0300-\\u036f]", "g");
const GLYPH_RE = new RegExp("[\\u2022\\u25cf\\u25aa\\u2023\\u00b7|:,]", "g");
const ZERO_RE = new RegExp("[\\u200b-\\u200d\\ufeff]", "g");

/** Same simplifications the PDF applies, plus lower-casing, so text compares equal to its render. */
function normalizeText(input: string, joinHyphens = true): string {
  let s = input.normalize("NFC");
  if (joinHyphens) s = s.replace(/(\w)[-\u2010\u2011]\s*\n\s*(\w)/g, "$1$2");
  s = s
    .replace(SMART_RE, (c) => SMART[c] ?? c)
    .replace(SPACE_RE, " ")
    .replace(ZERO_RE, "")
    .normalize("NFD")
    .replace(MARKS_RE, "")
    .toLowerCase()
    // bullet glyphs and the separators the PDF inserts between fields
    .replace(GLYPH_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

const HEADING_ALIASES: Readonly<Record<string, SectionId>> = { technicalskills: "skills" };

/** Headings are compared with all spaces removed: templates letter-space them ("E X P E R I E N C E"). */
const compact = (s: string): string => s.replace(/\s+/g, "");

/**
 * Maps a section heading as shown in the PDF to its section. Tolerates upper case and the
 * letter-spaced headings some templates extract as "E X P E R I E N C E".
 */
export function sectionFromHeading(text: string): SectionId | null {
  const n = compact(normalizeText(text));
  if (!n) return null;
  for (const id of SECTION_IDS) {
    if (compact(normalizeText(SECTION_TITLES[id])) === n) return id;
  }
  return HEADING_ALIASES[n] ?? null;
}

/* ---------- Contact (the header block) ---------- */

/** One editable contact string, keyed by the form field that holds it. */
export interface ContactCandidate {
  fieldId: string;
  text: string;
}

const urlText = (u: string): string => u.replace(/^[a-z]+:\/\//i, "").replace(/^www\./i, "");

/** The contact strings that can appear in the PDF header (name, email, phone, place, links). */
export function buildContactIndex(basics: Resume["basics"]): ContactCandidate[] {
  const out: ContactCandidate[] = [];
  const add = (fieldId: string, text: string): void => {
    if (filled(text)) out.push({ fieldId, text });
  };
  add("basics.name", basics.name);
  add("basics.email", basics.email);
  add("basics.phone", basics.phone);
  add("basics.location", basics.location);
  basics.links.forEach((l, i) => {
    add(`basics.links.${i}.label`, l.label);
    const url = urlText(l.url);
    add(`basics.links.${i}.url`, url);
    // Links may be drawn as just the username (the last path segment).
    const user = url.split("/").filter(Boolean).pop();
    if (user && user !== url) add(`basics.links.${i}.url`, user);
  });
  return out;
}

/** The contact field whose text equals the clicked text, or that the clicked text sits inside. */
export function matchContact(index: ContactCandidate[], clicked: string): string | null {
  const sel = compact(normalizeText(clicked));
  if (sel.length < 2) return null;
  const norm = (c: ContactCandidate): string => compact(normalizeText(c.text));
  const exact = index.filter((c) => norm(c) === sel);
  if (exact.length > 0) return exact[0]?.fieldId ?? null;
  const inside = index.filter(
    (c) => norm(c).includes(sel) || (norm(c).length >= 3 && sel.includes(norm(c))),
  );
  return inside.length === 1 ? (inside[0]?.fieldId ?? null) : null;
}

/* ---------- Matching ---------- */

const MIN_LEN = 3;

interface Norm {
  c: FieldCandidate;
  n: string;
  tokens: Set<string>;
}

function pick(
  found: Norm[],
  section: SectionId | undefined,
  exact: (x: Norm) => boolean,
): FieldCandidate | null {
  if (found.length === 0) return null;
  if (found.length === 1) return found[0]?.c ?? null;
  let pool = found;
  const eq = pool.filter(exact);
  if (eq.length > 0) pool = eq;
  if (pool.length > 1 && section) {
    const inSection = pool.filter((x) => x.c.section === section);
    if (inSection.length > 0) pool = inSection;
  }
  return pool.length === 1 ? (pool[0]?.c ?? null) : null;
}

function matchOne(
  norms: Norm[],
  sel: string,
  section: SectionId | undefined,
): FieldCandidate | null {
  if (sel.length < MIN_LEN) return null;

  // 1. The selection sits inside a field (a wrapped line, the whole bullet, or a few words).
  const inside = pick(
    norms.filter((x) => x.n.includes(sel)),
    section,
    (x) => x.n === sel,
  );
  if (inside) return inside;
  if (norms.some((x) => x.n.includes(sel))) return null; // ambiguous: don't guess further

  // 2. The selection spans a whole field plus a little extra (glyphs, a neighbouring cell).
  const around = pick(
    norms.filter(
      (x) => x.n.length >= MIN_LEN && sel.includes(x.n) && x.n.length >= sel.length * 0.6,
    ),
    section,
    () => false,
  );
  if (around) return around;

  // 3. Token overlap, only when one candidate is clearly best.
  const tokens = new Set(sel.split(" ").filter((t) => t.length > 1));
  if (tokens.size < 3) return null;
  const scored = norms
    .map((x) => {
      let hit = 0;
      for (const t of tokens) if (x.tokens.has(t)) hit++;
      return { x, score: hit / tokens.size };
    })
    .filter((s) => s.score >= 0.8)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best) return null;
  const tied = scored.filter((s) => best.score - s.score < 0.1);
  if (tied.length === 1) return best.x.c;
  if (section) {
    const inSection = tied.filter((s) => s.x.c.section === section);
    if (inSection.length === 1) return inSection[0]?.x.c ?? null;
  }
  return null;
}

/**
 * Finds the field a text selection from the PDF belongs to. Returns null for selections that are
 * too short or that fit several fields (unless `opts.section` singles one out).
 */
export function matchSelection(
  index: FieldCandidate[],
  selected: string,
  opts?: { section?: SectionId },
): FieldCandidate | null {
  const norms: Norm[] = index.map((c) => {
    const n = normalizeText(c.text);
    return { c, n, tokens: new Set(n.split(" ").filter((t) => t.length > 1)) };
  });
  const variants = new Set([normalizeText(selected, true), normalizeText(selected, false)]);
  for (const sel of variants) {
    const hit = matchOne(norms, sel, opts?.section);
    if (hit) return hit;
  }
  return null;
}
