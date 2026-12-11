import { GLUE, OVERCLAIM } from "../keywords/draft.ts";
import { indexMatches, indexText, tokenize, type TextIndex } from "../keywords/match.ts";
import { extractFacts, type Facts } from "../tighten/tighten.ts";

/** Everything a checked value is allowed to rely on, indexed once. */
export interface Ground {
  text: string;
  facts: Facts;
  words: ReadonlySet<string>;
  index: TextIndex;
  years: ReadonlySet<string>;
  digits: string;
  compact: string;
}

export type GroundCheck = { ok: true } | { ok: false; reason: string };

/** Neutral verbs a polished line may add without adding a claim. Never outcome or rank words. */
export const POLISH_GLUE: ReadonlySet<string> = new Set(
  [
    "organized",
    "coordinated",
    "handled",
    "prepared",
    "assisted",
    "helped",
    "collaborated",
    "documented",
    "presented",
    "researched",
    "learned",
    "completed",
    "participated",
    "trained",
    "served",
    "taught",
  ].flatMap((w) => tokenize(w)),
);

function yearsOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?<!\d)\d{4}(?!\d)/g)) out.add(m[0]);
  for (const m of text.matchAll(/['’](\d{2})(?!\d)/g)) out.add(`20${m[1] ?? ""}`);
  return out;
}

/** Digits only, so a phone number matches however it is punctuated; other text breaks runs. */
function digitsOf(text: string): string {
  return text.replace(/(?<=\d)[ \-.()+]+(?=\d)/g, "").replace(/\D+/g, "|");
}

const compactOf = (s: string): string =>
  s
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/www\./g, "")
    .replace(/\s+/g, "");

export function buildGround(parts: readonly string[]): Ground {
  const text = parts.filter((p) => p.trim() !== "").join("\n");
  return {
    text,
    facts: extractFacts(text, true),
    words: new Set(tokenize(text)),
    index: indexText(text),
    years: yearsOf(text),
    digits: digitsOf(text),
    compact: compactOf(text),
  };
}

/** A name, title, school, tool... is supported when the material says it (aliases allowed). */
export function supportsName(g: Ground, value: string): boolean {
  if (!value.trim()) return true;
  if (indexMatches(g.index, value)) return true;
  return tokenize(value, false).every((t) => g.words.has(t));
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const SEASONS = ["spring", "summer", "fall", "autumn", "winter"];
const DATE_FREE = new Set([
  "to",
  "until",
  "since",
  "from",
  "through",
  "thru",
  "expected",
  "and",
  "of",
  "in",
  "the",
]);
const NOW_RE = /\b(?:present|currently?|now|ongoing|still|today)\b/i;

const monthRe = (month: string): RegExp =>
  new RegExp(
    `\\b(?:${month}|${month.slice(0, 3)}\\.?${month === "september" ? "|sept" : ""})\\b`,
    "i",
  );

const mentions = (g: Ground, word: string): boolean =>
  new RegExp(`\\b${word}\\b`, "i").test(g.text);

function monthOf(w: string): string | null {
  if (w.length < 3) return null;
  const hit = MONTHS.find((m) => m.startsWith(w) || (m === "september" && w === "sept"));
  return hit ?? null;
}

/**
 * Dates are supported when every year, number, month, season and word in them comes from the
 * material. "Present" needs the material to say present, current, now, ongoing, still or today.
 */
export function supportsDates(g: Ground, value: string): boolean {
  if (!value.trim()) return true;
  for (const m of value.matchAll(/(?<!\d)\d{4}(?!\d)/g)) if (!g.years.has(m[0])) return false;
  for (const m of value.matchAll(/['’](\d{2})(?!\d)/g)) {
    if (!g.years.has(`20${m[1] ?? ""}`)) return false;
  }
  const rest = value
    .toLowerCase()
    .replace(/(?<!\d)\d{4}(?!\d)/g, " ")
    .replace(/['’]\d{2}(?!\d)/g, " ");
  for (const w of rest.split(/[^a-z0-9]+/).filter(Boolean)) {
    if (DATE_FREE.has(w)) continue;
    if (/^\d+$/.test(w)) {
      if (!g.facts.numbers.has(w) && !g.words.has(w)) return false;
      continue;
    }
    if (w === "present" || w === "current" || w === "now") {
      if (!NOW_RE.test(g.text)) return false;
      continue;
    }
    const month = monthOf(w);
    if (month) {
      if (!monthRe(month).test(g.text)) return false;
      continue;
    }
    if (SEASONS.includes(w)) {
      if (!mentions(g, w)) return false;
      continue;
    }
    const t = tokenize(w)[0];
    if (t !== undefined && !g.words.has(t)) return false;
  }
  return true;
}

/** Contact details must appear literally in the material. */
export function supportsContact(
  g: Ground,
  kind: "email" | "phone" | "url",
  value: string,
): boolean {
  const v = value.trim();
  if (!v) return true;
  if (kind === "email") return g.text.toLowerCase().includes(v.toLowerCase());
  if (kind === "phone") {
    const d = v.replace(/\D/g, "");
    return d.length >= 7 && g.digits.includes(d);
  }
  const c = compactOf(v).replace(/\/+$/, "");
  return c.length > 3 && g.compact.includes(c);
}

const MAX_BULLET = 240;
const MAX_SUMMARY = 420;
const MAX_SENTENCES = 3;
const FIRST_PERSON = /\b(?:i|my|me|we|our)\b/i;

/**
 * The truthfulness core shared by verify and polish: could this line have been written from the
 * material alone? Names and numbers come from `names` (one entry's material), plain wording from
 * `words` (all material). With `original`, every fact of it must survive.
 */
export function checkGroundedLine(
  line: string,
  a: {
    kind: "bullet" | "summary";
    names: Ground;
    words: Ground;
    original?: string | undefined;
    budget: number;
  },
): GroundCheck {
  const text = line.trim();
  if (!text) return { ok: false, reason: "Empty line." };
  if (text.includes("\n")) return { ok: false, reason: "Spans several lines." };
  if (/^["'`“‘]|["'`”’]$|^(?:[-*•]|\d+[.)])\s|\*\*/.test(text)) {
    return { ok: false, reason: "Contains quotes, markdown or bullet markers." };
  }
  if (FIRST_PERSON.test(text)) return { ok: false, reason: "Uses the first person." };
  if (a.kind === "bullet" && text.length > MAX_BULLET) return { ok: false, reason: "Too long." };
  if (a.kind === "summary") {
    if (text.length > MAX_SUMMARY) return { ok: false, reason: "Too long." };
    if (text.split(/(?<=[.!?])\s+/).filter(Boolean).length > MAX_SENTENCES) {
      return { ok: false, reason: "More than three sentences." };
    }
  }

  const original = a.original?.trim() ?? "";
  if (original && text.length > original.length * 1.5 + 40) {
    return { ok: false, reason: "Too long for a reword." };
  }
  const known = original ? extractFacts(original, true) : null;
  const have = extractFacts(text, true);
  for (const n of have.numbers) {
    if (!a.names.facts.numbers.has(n) && !known?.numbers.has(n)) {
      return { ok: false, reason: `Added the number ${n}.` };
    }
  }
  const originalWords = new Set(tokenize(original));
  for (const n of extractFacts(text).names) {
    const stems = tokenize(n);
    const supported =
      a.names.facts.names.has(n) ||
      (known?.names.has(n) ?? false) ||
      stems.every((t) => a.names.words.has(t) || originalWords.has(t));
    if (!supported) return { ok: false, reason: `Added "${n}".` };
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

  const every = tokenize(text, false);
  const claims = every.filter(
    (t) => OVERCLAIM.has(t) && !a.names.words.has(t) && !originalWords.has(t),
  );
  if (claims.length > 0) {
    return { ok: false, reason: `Claims "${claims[0] ?? ""}", which your notes do not say.` };
  }
  const long = every.filter((t) => t.length >= 4);
  const novel = long.filter(
    (t) => !a.words.words.has(t) && !originalWords.has(t) && !GLUE.has(t) && !POLISH_GLUE.has(t),
  );
  const allowed = Math.max(2, Math.floor(long.length * a.budget));
  if (novel.length > allowed) {
    return {
      ok: false,
      reason: `Adds wording beyond your notes: ${novel.slice(0, 3).join(", ")}.`,
    };
  }
  return { ok: true };
}
