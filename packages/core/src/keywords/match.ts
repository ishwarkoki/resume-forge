import type { Resume } from "../schema/resume.ts";
import { ALIAS_GROUPS } from "./aliases.ts";

/** Filler a job post wraps around a skill ("experience with", "strong ... skills"). */
const FILLER = new Set([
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
  "as",
  "using",
  "use",
  "experience",
  "experienced",
  "strong",
  "knowledge",
  "proficiency",
  "proficient",
  "familiarity",
  "familiar",
  "working",
  "solid",
  "understanding",
  "ability",
  "skills",
  "skill",
  "expertise",
  "hands",
  "on",
]);

const MARKS = new RegExp("[\\u0300-\\u036f]", "g");

/** Plural, "-ing", "-ed" folding, so "pipelines" = "pipeline" and "modeling" = "model". Both sides of a comparison are stemmed alike, so only collisions matter. */
function stem(w: string): string {
  if (w.length < 4 || /[+#\d]/.test(w)) return w;
  let s = w;
  if (s.endsWith("ies") && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (/(?:sses|xes|ches|shes)$/.test(s)) s = s.slice(0, -2);
  else if (s.endsWith("ing") && s.length > 6) s = s.slice(0, -3);
  else if (s.endsWith("ed") && s.length > 5) s = s.slice(0, -2);
  else if (s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  return s.length > 4 && s.endsWith("e") ? s.slice(0, -1) : s;
}

/**
 * Lower-cased, accent-free word stems. Keeps "c++", "c#" and joins "node.js" to "nodejs"; "CI/CD"
 * and "machine-learning" split into their words.
 */
export function tokenize(input: string, keepFiller = true): string[] {
  const s = input
    .normalize("NFD")
    .replace(MARKS, "")
    .toLowerCase()
    .replace(/[‘’']/g, "")
    .replace(/&/g, " and ")
    .replace(/(^|[^a-z0-9])\.net\b/g, "$1dotnet");
  const out: string[] = [];
  for (const raw of s.split(/[^a-z0-9+#.]+/)) {
    const t = raw.replace(/^\.+|\.+$/g, "").replace(/\./g, "");
    if (!t || !/[a-z0-9]/.test(t)) continue;
    if (!keepFiller && FILLER.has(t)) continue;
    out.push(stem(t));
  }
  return out;
}

/** The word stems of a keyword that carry meaning (filler removed, unless nothing else is left). */
export function significantTokens(keyword: string): string[] {
  const all = tokenize(keyword);
  const sig = tokenize(keyword, false);
  return sig.length > 0 ? sig : all;
}

const MAX_WINDOW = 5;

/** Every run of 1..5 consecutive words, joined: "node js" and "nodejs" both yield "nodejs". */
function windows(tokens: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    let joined = "";
    for (let n = 0; n < MAX_WINDOW && i + n < tokens.length; n++) {
      joined += tokens[i + n] ?? "";
      out.add(joined);
    }
  }
  return out;
}

const keyOf = (s: string): string => significantTokens(s).join("");

const ALIAS_KEYS: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of ALIAS_GROUPS) {
    const keys = new Set(group.map(keyOf).filter(Boolean));
    for (const k of keys) map.set(k, keys);
  }
  return map;
})();

/** Short parenthetical on a keyword is an alias ("Kubernetes (K8s)"); a list in it is not. */
function parenAlias(keyword: string): string | null {
  const m = /\(([^()]*)\)/.exec(keyword);
  const inner = m?.[1]?.trim() ?? "";
  if (!inner || /[,;/]|^(?:e\.g|i\.e|such as|incl)/i.test(inner)) return null;
  return tokenize(inner).length <= 2 ? inner : null;
}

/** All spellings that count as this keyword: itself, its parenthetical alias, its synonym group. */
export function keywordKeys(keyword: string): Set<string> {
  const keys = new Set<string>();
  const main = keyword.replace(/\([^()]*\)/g, " ");
  const forms = [main];
  const alias = parenAlias(keyword);
  if (alias) forms.push(alias);
  for (const form of forms) {
    const k = keyOf(form);
    if (!k) continue;
    keys.add(k);
    for (const a of ALIAS_KEYS.get(k) ?? []) keys.add(a);
  }
  return keys;
}

/** Long job phrases ("distributed data processing frameworks") are met when one line covers most. */
const PHRASE_WORDS = 4;
const PHRASE_SHARE = 0.75;

export interface TextIndex {
  windows: Set<string>;
  lines: Set<string>[];
}

export function indexText(text: string): TextIndex {
  const lines = text.split("\n").map((l) => new Set(tokenize(l)));
  // Words only join inside one list item or sentence fragment, never across a comma or line.
  const all = new Set<string>();
  for (const part of text.split(/[\n,;|\u2022\u00b7]+/)) {
    for (const w of windows(tokenize(part))) all.add(w);
  }
  return { windows: all, lines };
}

export function indexMatches(index: TextIndex, keyword: string): boolean {
  if (!keyword.trim()) return false;
  for (const k of keywordKeys(keyword)) if (index.windows.has(k)) return true;
  const sig = significantTokens(keyword);
  if (sig.length >= PHRASE_WORDS) {
    return index.lines.some(
      (line) => sig.filter((t) => line.has(t)).length >= Math.ceil(sig.length * PHRASE_SHARE),
    );
  }
  return false;
}

/** True when the keyword (or a synonym, plural or respelling) is present as whole words. */
export function containsKeyword(text: string, keyword: string): boolean {
  return indexMatches(indexText(text), keyword);
}

/** Every line of the resume with where it lives, for scoring and evidence. */
export interface ResumeLine {
  text: string;
  /** Field id the line belongs to ("summary", "experience.0.bullets.1", "skills.0.items"...). */
  id: string;
  section: "summary" | "skills" | "experience" | "projects" | "education" | "certifications";
  /** Index of the experience/project entry, when there is one. */
  entry?: number;
  bullet?: boolean;
}

export function resumeLines(r: Resume): ResumeLine[] {
  const out: ResumeLine[] = [];
  const add = (l: ResumeLine): void => {
    if (l.text.trim()) out.push(l);
  };
  add({ text: r.summary, id: "summary", section: "summary" });
  r.skills.forEach((s, i) => {
    add({
      text: [s.category, ...s.items].filter(Boolean).join(": "),
      id: `skills.${i}.items`,
      section: "skills",
    });
  });
  r.experience.forEach((e, i) => {
    add({
      text: `${e.role} ${e.company}`,
      id: `experience.${i}.role`,
      section: "experience",
      entry: i,
    });
    e.bullets.forEach((b, j) => {
      add({
        text: b,
        id: `experience.${i}.bullets.${j}`,
        section: "experience",
        entry: i,
        bullet: true,
      });
    });
  });
  r.projects.forEach((p, i) => {
    add({ text: `${p.name} ${p.tech}`, id: `projects.${i}.name`, section: "projects", entry: i });
    p.bullets.forEach((b, j) => {
      add({
        text: b,
        id: `projects.${i}.bullets.${j}`,
        section: "projects",
        entry: i,
        bullet: true,
      });
    });
  });
  r.education.forEach((e, i) => {
    add({
      text: `${e.degree} ${e.school} ${e.details}`,
      id: `education.${i}`,
      section: "education",
    });
  });
  r.certifications.forEach((c, i) => {
    add({ text: c, id: `certifications.${i}`, section: "certifications" });
  });
  return out;
}
