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

export function buildGenerateUser(
  analysis: Analysis,
  jobText: string,
  answers: Readonly<Record<string, string>>,
  freedom: Freedom,
): string {
  return JSON.stringify({
    freedom,
    resume: analysis.profile,
    job: analysis.job,
    job_description: clip(jobText.trim()),
    gaps: analysis.gaps,
    user_answers: answeredQuestions(analysis, answers),
    reminder:
      "Use only facts from the resume and the user_answers. Never invent employers, titles, dates, degrees, certifications or metrics.",
  });
}

export function todayLong(now: Date = new Date()): string {
  return now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
