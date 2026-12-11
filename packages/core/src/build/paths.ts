import type { Resume } from "../schema/resume.ts";
import type { EntryKey, FieldPath } from "./types.ts";

type EntrySection = "experience" | "projects" | "education";
const FACT_KEYS: Readonly<Record<EntrySection, readonly string[]>> = {
  experience: ["role", "company", "location", "dates"],
  projects: ["name", "tech", "dates", "link"],
  education: ["school", "degree", "location", "dates", "details"],
};
const BASICS = ["name", "email", "phone", "location"] as const;
type BasicsKey = (typeof BASICS)[number];

const isEntrySection = (s: string | undefined): s is EntrySection =>
  s === "experience" || s === "projects" || s === "education";
const isBasics = (s: string | undefined): s is BasicsKey =>
  s !== undefined && (BASICS as readonly string[]).includes(s);

function index(s: string | undefined): number | null {
  return s !== undefined && /^\d+$/.test(s) ? Number(s) : null;
}

type Parsed =
  | { t: "summary" }
  | { t: "basics"; key: BasicsKey }
  | { t: "fact"; section: EntrySection; i: number; key: string }
  | { t: "bullet"; section: "experience" | "projects"; i: number; j: number }
  | { t: "skills"; i: number }
  | { t: "cert"; i: number };

function parse(path: FieldPath): Parsed | null {
  const p = path.split(".");
  const [a, b, c, d] = p;
  if (path === "summary") return { t: "summary" };
  if (a === "basics" && p.length === 2 && isBasics(b)) return { t: "basics", key: b };
  const i = index(b);
  if (i === null) return null;
  if (a === "certifications" && p.length === 2) return { t: "cert", i };
  if (a === "skills" && p.length === 3 && c === "items") return { t: "skills", i };
  if (!isEntrySection(a)) return null;
  if (p.length === 3 && c && FACT_KEYS[a].includes(c)) return { t: "fact", section: a, i, key: c };
  const j = index(d);
  if (p.length === 4 && c === "bullets" && j !== null && (a === "experience" || a === "projects")) {
    return { t: "bullet", section: a, i, j };
  }
  return null;
}

const splitItems = (s: string): string[] =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/** Reads one field as text; undefined when the path does not exist. */
export function getField(r: Resume, path: FieldPath): string | undefined {
  const p = parse(path);
  if (!p) return undefined;
  switch (p.t) {
    case "summary":
      return r.summary;
    case "basics":
      return r.basics[p.key];
    case "fact": {
      const e = r[p.section][p.i] as Record<string, unknown> | undefined;
      const v = e?.[p.key];
      return typeof v === "string" ? v : undefined;
    }
    case "bullet":
      return r[p.section][p.i]?.bullets[p.j];
    case "skills": {
      const g = r.skills[p.i];
      return g ? g.items.join(", ") : undefined;
    }
    case "cert":
      return r.certifications[p.i];
  }
}

function mapAt<T>(list: readonly T[], i: number, fn: (x: T) => T): T[] {
  return list.map((x, k) => (k === i ? fn(x) : x));
}

/** Returns a new resume with one field set. Unknown paths return the resume unchanged. */
export function setField(r: Resume, path: FieldPath, value: string): Resume {
  const p = parse(path);
  if (!p) return r;
  switch (p.t) {
    case "summary":
      return { ...r, summary: value };
    case "basics":
      return { ...r, basics: { ...r.basics, [p.key]: value } };
    case "fact": {
      if (r[p.section][p.i] === undefined) return r;
      const list = mapAt(r[p.section] as object[], p.i, (e) => ({ ...e, [p.key]: value }));
      return { ...r, [p.section]: list };
    }
    case "bullet": {
      const e = r[p.section][p.i];
      if (!e || p.j > e.bullets.length) return r;
      const bullets =
        p.j === e.bullets.length ? [...e.bullets, value] : mapAt(e.bullets, p.j, () => value);
      const list = mapAt(r[p.section] as { bullets: string[] }[], p.i, (x) => ({ ...x, bullets }));
      return { ...r, [p.section]: list };
    }
    case "skills":
      if (!r.skills[p.i]) return r;
      return { ...r, skills: mapAt(r.skills, p.i, (g) => ({ ...g, items: splitItems(value) })) };
    case "cert":
      if (p.i > r.certifications.length) return r;
      return {
        ...r,
        certifications:
          p.i === r.certifications.length
            ? [...r.certifications, value]
            : mapAt(r.certifications, p.i, () => value),
      };
  }
}

/** Removes one bullet line. Unknown paths return the resume unchanged. */
export function removeBullet(r: Resume, path: FieldPath): Resume {
  const p = parse(path);
  if (p?.t !== "bullet") return r;
  const e = r[p.section][p.i];
  if (!e || p.j >= e.bullets.length) return r;
  const bullets = e.bullets.filter((_, k) => k !== p.j);
  const list = mapAt(r[p.section] as { bullets: string[] }[], p.i, (x) => ({ ...x, bullets }));
  return { ...r, [p.section]: list };
}

/** Drops whole entries by their original index ("experience.1"). Unknown keys are ignored. */
export function removeEntries(r: Resume, keys: readonly EntryKey[]): Resume {
  const drop: Record<EntrySection, Set<number>> = {
    experience: new Set(),
    projects: new Set(),
    education: new Set(),
  };
  for (const k of keys) {
    const [s, n] = k.split(".");
    const i = index(n);
    if (isEntrySection(s) && i !== null && k.split(".").length === 2) drop[s].add(i);
  }
  return {
    ...r,
    experience: r.experience.filter((_, i) => !drop.experience.has(i)),
    projects: r.projects.filter((_, i) => !drop.projects.has(i)),
    education: r.education.filter((_, i) => !drop.education.has(i)),
  };
}

/** Trim, collapse spaces, strip list markers, capitalise the first letter. */
export function tidyLine(s: string): string {
  const t = s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[-*•–—▪●]|\d+[.)])\s+/, "")
    .replace(/^[-*•–—▪●](?=\S)/, "")
    .trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
