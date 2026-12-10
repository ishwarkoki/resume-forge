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

/** Flatten a resume into the plain text an ATS parser would see. */
export function resumeText(r: Resume): string {
  return [
    r.basics.name,
    r.summary,
    ...r.skills.flatMap((s) => [s.category, ...s.items]),
    ...r.experience.flatMap((e) => [e.role, e.company, ...e.bullets]),
    ...r.projects.flatMap((p) => [p.name, p.tech, ...p.bullets]),
    ...r.education.flatMap((e) => [e.school, e.degree, e.details]),
    ...r.certifications,
  ]
    .join("\n")
    .toLowerCase();
}

/** True when the keyword appears as a whole token (so "Java" does not match "JavaScript"). */
export function containsKeyword(text: string, keyword: string): boolean {
  const k = keyword.trim().toLowerCase();
  if (!k) return false;
  const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9+#])${esc}($|[^a-z0-9+#])`).test(text);
}

export function scoreResume(r: Resume, job: Pick<Job, "must_have" | "nice_to_have">): AtsReport {
  const text = resumeText(r);
  const hits: KeywordHit[] = [
    ...job.must_have.map((keyword) => ({
      keyword,
      tier: "must" as const,
      found: containsKeyword(text, keyword),
    })),
    ...job.nice_to_have.map((keyword) => ({
      keyword,
      tier: "nice" as const,
      found: containsKeyword(text, keyword),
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
