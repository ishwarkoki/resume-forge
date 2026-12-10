import { indexMatches, indexText, resumeLines, tokenize } from "../keywords/match.ts";
import type { Job, Resume } from "../schema/resume.ts";

export interface KeywordHit {
  keyword: string;
  tier: "must" | "nice";
  found: boolean;
}

export interface AtsReport {
  /** Weighted coverage, 0-100 (must-have counts 3x). */
  score: number;
  hits: KeywordHit[];
  missing: string[];
}

/** Keywords the model returned, trimmed and de-duplicated (a must-have wins over a nice-to-have). */
export function cleanJobKeywords(job: Pick<Job, "must_have" | "nice_to_have">): {
  must_have: string[];
  nice_to_have: string[];
} {
  const seen = new Set<string>();
  const take = (list: readonly string[]): string[] =>
    list
      .map((k) => k.trim())
      .filter((k) => {
        const id = tokenize(k).join(" ");
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
  const must_have = take(job.must_have);
  return { must_have, nice_to_have: take(job.nice_to_have) };
}

export function scoreResume(r: Resume, job: Pick<Job, "must_have" | "nice_to_have">): AtsReport {
  const index = indexText(
    resumeLines(r)
      .map((l) => l.text)
      .join("\n"),
  );
  const kw = cleanJobKeywords(job);
  const hits: KeywordHit[] = [
    ...kw.must_have.map((keyword) => ({
      keyword,
      tier: "must" as const,
      found: indexMatches(index, keyword),
    })),
    ...kw.nice_to_have.map((keyword) => ({
      keyword,
      tier: "nice" as const,
      found: indexMatches(index, keyword),
    })),
  ];
  const weight = (h: KeywordHit): number => (h.tier === "must" ? 3 : 1);
  const total = hits.reduce((s, h) => s + weight(h), 0);
  const got = hits.filter((h) => h.found).reduce((s, h) => s + weight(h), 0);
  return {
    score: total ? Math.round((100 * got) / total) : 0,
    hits,
    missing: hits.filter((h) => !h.found).map((h) => h.keyword),
  };
}
