import type { Resume } from "../schema/resume.ts";
import { RELATED_TERMS } from "./aliases.ts";
import {
  containsKeyword,
  keywordKeys,
  resumeLines,
  significantTokens,
  tokenize,
  type ResumeLine,
} from "./match.ts";

export interface EvidenceItem {
  text: string;
  /** "resume" = the resume being edited; the others are material the user already supplied. */
  source: "resume" | "profile" | "original";
  /** True when the line contains the keyword itself (or a synonym), not just a neighbour term. */
  exact: boolean;
  /** Where it sits in the resume being edited (only for source "resume"). */
  line?: ResumeLine;
}

const RELATED: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(RELATED_TERMS).map(([k, v]) => [[...keywordKeys(k)][0] ?? k, v]),
);

function relatedTerms(keyword: string): string[] {
  const out: string[] = [];
  for (const k of keywordKeys(keyword)) out.push(...(RELATED.get(k) ?? []));
  return out;
}

/** A line is related when it uses a neighbour term or shares most of a multi-word keyword. */
function isRelated(line: string, keyword: string): boolean {
  const lower = line.toLowerCase();
  if (relatedTerms(keyword).some((t) => lower.includes(t))) return true;
  const sig = significantTokens(keyword);
  if (sig.length < 2) return false;
  const have = new Set(tokenize(line));
  const shared = sig.filter((t) => have.has(t));
  return shared.length >= Math.ceil(sig.length / 2) && shared.some((t) => t.length >= 4);
}

const norm = (s: string): string => tokenize(s).join(" ");

export interface EvidenceSources {
  /** The parsed resume from the analysis step: what the user originally had, before generation. */
  profile?: Resume | null | undefined;
  /** The raw text of the uploaded resume. */
  originalText?: string | undefined;
}

/**
 * What the user's own material already says about a keyword: lines that contain it (a synonym or
 * a spelling the generator dropped) or sit right next to it. Never invents: it only quotes lines.
 */
export function findEvidence(
  keyword: string,
  resume: Resume,
  extra: EvidenceSources = {},
  limit = 4,
): EvidenceItem[] {
  const found: EvidenceItem[] = [];
  const seen = new Set<string>();
  const consider = (text: string, source: EvidenceItem["source"], line?: ResumeLine): void => {
    const key = norm(text);
    if (!key || seen.has(key) || text.trim().length < 8) return;
    const exact = containsKeyword(text, keyword);
    if (!exact && !isRelated(text, keyword)) return;
    seen.add(key);
    found.push({ text: text.trim(), source, exact, ...(line ? { line } : {}) });
  };
  const current = resumeLines(resume);
  for (const l of current) consider(l.text, "resume", l);
  // Mark everything already in the resume as seen so profile/original repeats are not listed twice.
  for (const l of current) seen.add(norm(l.text));
  if (extra.profile) for (const l of resumeLines(extra.profile)) consider(l.text, "profile");
  for (const raw of (extra.originalText ?? "").split("\n")) consider(raw, "original");
  const rank = (e: EvidenceItem): number =>
    (e.exact ? 0 : 10) +
    (e.source === "resume" ? 0 : e.source === "profile" ? 2 : 4) +
    (e.line?.bullet ? 0 : 1);
  return found.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

/** The sentence of the job description that mentions the keyword, for context in the UI. */
export function jobContext(jobText: string, keyword: string): string | null {
  for (const part of jobText.split(/(?<=[.!?])\s+|\n+/)) {
    const t = part.replace(/^[\s\-*•]+/, "").trim();
    if (t && containsKeyword(t, keyword)) return t.length > 240 ? `${t.slice(0, 237)}...` : t;
  }
  return null;
}
