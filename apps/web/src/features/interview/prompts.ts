import type { Analysis, Freedom } from "@resume-forge/core";

const MAX_CHARS = 24_000;
const clip = (s: string): string => (s.length > MAX_CHARS ? s.slice(0, MAX_CHARS) : s);

export function buildAnalyzeUser(resumeText: string, jobText: string): string {
  return `RESUME:\n${clip(resumeText.trim())}\n\nJOB DESCRIPTION:\n${clip(jobText.trim())}`;
}

export interface AnsweredQuestion {
  question: string;
  answer: string;
}

export function answeredQuestions(
  analysis: Analysis,
  answers: Readonly<Record<string, string>>,
): AnsweredQuestion[] {
  return analysis.questions
    .map((q) => ({ question: q.q, answer: (answers[q.id] ?? "").trim() }))
    .filter((a) => a.answer.length > 0);
}

export interface KeywordAnswer {
  keywords: string[];
  answer: string;
}

/** The user's own words about job keywords, minus any keyword they said they do not have. */
export function keywordAnswers(
  analysis: Analysis,
  answers: Readonly<Record<string, string>>,
  skipped: readonly string[],
): KeywordAnswer[] {
  const skip = new Set(skipped.map((k) => k.toLowerCase()));
  return analysis.questions
    .filter((q) => q.keywords.length > 0)
    .map((q) => ({
      keywords: q.keywords.filter((k) => !skip.has(k.toLowerCase())),
      answer: (answers[q.id] ?? "").trim(),
    }))
    .filter((a) => a.answer.length > 0 && a.keywords.length > 0);
}

export function buildGenerateUser(
  analysis: Analysis,
  jobText: string,
  answers: Readonly<Record<string, string>>,
  freedom: Freedom,
  skipped: readonly string[] = [],
): string {
  return JSON.stringify({
    freedom,
    resume: analysis.profile,
    job: analysis.job,
    job_description: clip(jobText.trim()),
    gaps: analysis.gaps.filter((g) => !skipped.some((k) => k.toLowerCase() === g.toLowerCase())),
    user_answers: answeredQuestions(analysis, answers),
    keyword_answers: keywordAnswers(analysis, answers, skipped),
    skipped_keywords: skipped,
    reminder:
      "Use only facts from the resume and the user_answers. Never invent employers, titles, dates, degrees, certifications or metrics.",
  });
}

export function todayLong(now: Date = new Date()): string {
  return now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
