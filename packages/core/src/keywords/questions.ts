import { scoreResume } from "../ats/score.ts";
import type { Analysis, Job, Question, Resume } from "../schema/resume.ts";
import { KEYWORD_CATEGORIES } from "./aliases.ts";
import { containsKeyword, keywordKeys } from "./match.ts";

/** Most keyword questions we ask: past this, related leftovers share one question. */
export const MAX_KEYWORD_QUESTIONS = 8;
/** Extra questions the model may add (metrics, contact details), after the keyword ones. */
const MAX_EXTRA_QUESTIONS = 2;

interface Group {
  label: string | null;
  keywords: string[];
  must: boolean;
}

function categoryOf(keyword: string): string | null {
  const keys = keywordKeys(keyword);
  for (const c of KEYWORD_CATEGORIES) {
    for (const m of c.members) {
      for (const k of keywordKeys(m)) if (keys.has(k)) return c.label;
    }
  }
  return null;
}

function questionFor(g: Group, id: string): Question {
  const list = g.keywords;
  const first = list[0] ?? "";
  const q =
    list.length === 1
      ? `Have you used ${first}? Say where and what you did with it (what it was for, how big, what came out). If you have not, choose "I have not used this".`
      : `Which of these have you really used: ${list.join(", ")}? For each one you have, say where and what you did. Leave out the ones you have not.`;
  const why = g.must
    ? "The job lists this as a requirement and your resume does not show it yet."
    : "The job lists this as a plus and your resume does not show it yet.";
  return { id, q, why, keywords: list };
}

/**
 * One question for every keyword the resume does not yet cover, must-haves first, related
 * keywords (cloud platforms, orchestrators...) grouped. At most `max` questions: when there are
 * more groups, the last question gathers the leftovers.
 */
export function planKeywordQuestions(
  profile: Resume,
  job: Pick<Job, "must_have" | "nice_to_have">,
  max = MAX_KEYWORD_QUESTIONS,
): Question[] {
  const report = scoreResume(profile, job);
  const ordered = [
    ...report.hits.filter((h) => !h.found && h.tier === "must"),
    ...report.hits.filter((h) => !h.found && h.tier === "nice"),
  ];
  const groups: Group[] = [];
  const byLabel = new Map<string, Group>();
  const seen = new Set<string>();
  for (const h of ordered) {
    const id = [...keywordKeys(h.keyword)].sort().join("|");
    if (seen.has(id)) continue;
    seen.add(id);
    const label = categoryOf(h.keyword);
    const existing = label ? byLabel.get(label) : undefined;
    if (existing) {
      existing.keywords.push(h.keyword);
      existing.must ||= h.tier === "must";
      continue;
    }
    const g: Group = { label, keywords: [h.keyword], must: h.tier === "must" };
    groups.push(g);
    if (label) byLabel.set(label, g);
  }
  let kept = groups;
  if (groups.length > max) {
    const head = groups.slice(0, max - 1);
    const rest = groups.slice(max - 1);
    kept = [
      ...head,
      {
        label: null,
        keywords: rest.flatMap((g) => g.keywords),
        must: rest.some((g) => g.must),
      },
    ];
  }
  return kept.map((g, i) => questionFor(g, `kw-${i + 1}`));
}

/**
 * The interview: a question per uncovered keyword, plus up to two of the model's own questions
 * that are not about those keywords. Ids are made unique so answers can never collide.
 */
export function buildInterview(
  profile: Resume,
  job: Pick<Job, "must_have" | "nice_to_have">,
  modelQuestions: readonly Question[],
): Question[] {
  const keywordQuestions = planKeywordQuestions(profile, job);
  const asked = keywordQuestions.flatMap((q) => q.keywords);
  const extras = modelQuestions
    .filter((q) => q.keywords.length === 0 && !asked.some((k) => containsKeyword(q.q, k)))
    .slice(0, MAX_EXTRA_QUESTIONS)
    .map((q, i) => ({ ...q, id: `q${i + 1}` }));
  return [...keywordQuestions, ...extras];
}

/** Requirements the resume does not show yet (the interview's "gaps"). */
export function uncoveredMustHaves(
  profile: Resume,
  job: Pick<Job, "must_have" | "nice_to_have">,
): string[] {
  return scoreResume(profile, job)
    .hits.filter((h) => h.tier === "must" && !h.found)
    .map((h) => h.keyword);
}

export interface InterviewProgress {
  total: number;
  left: number;
  leftKeywords: string[];
}

const ANSWER_MIN = 3;

/** A keyword is dealt with when its question has an answer or the user skipped it. */
export function interviewProgress(
  questions: readonly Question[],
  answers: Readonly<Record<string, string>>,
  skipped: readonly string[],
): InterviewProgress {
  const skip = new Set(skipped.map((s) => s.toLowerCase()));
  let total = 0;
  const leftKeywords: string[] = [];
  for (const q of questions) {
    const answered = (answers[q.id] ?? "").trim().length >= ANSWER_MIN;
    for (const k of q.keywords) {
      total++;
      if (!answered && !skip.has(k.toLowerCase())) leftKeywords.push(k);
    }
  }
  return { total, left: leftKeywords.length, leftKeywords };
}

/** The user's interview answer for a keyword, to pre-fill the editor panel. */
export function interviewNoteFor(
  questions: readonly Question[],
  answers: Readonly<Record<string, string>>,
  keyword: string,
): string {
  const q = questions.find((x) =>
    x.keywords.some((k) => k.toLowerCase() === keyword.toLowerCase()),
  );
  return q ? (answers[q.id] ?? "").trim() : "";
}

/**
 * The analysis as the interview needs it: keyword questions for everything uncovered, and the
 * must-have gaps measured by our own matcher rather than the model's opinion.
 */
export function finalizeAnalysis(a: Analysis): Analysis {
  return {
    ...a,
    gaps: uncoveredMustHaves(a.profile, a.job),
    questions: buildInterview(a.profile, a.job, a.questions),
  };
}

/** True for a resume with nothing to show: a sign the model returned an empty or broken document. */
export function resumeIsBlank(r: Resume): boolean {
  const bullets = [...r.experience, ...r.projects].some((e) => e.bullets.some((b) => b.trim()));
  const skills = r.skills.some((s) => s.items.some((i) => i.trim()));
  return !bullets && !skills && !r.summary.trim();
}
