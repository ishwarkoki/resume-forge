import type { Freedom } from "../schema/resume.ts";

export const FREEDOM_RULES: Readonly<Record<Freedom, string>> = {
  strict:
    "STRICT: only restate facts present in the resume and the user's answers. Reorder and re-word using the job's terminology where accurate. Add nothing new.",
  reframe:
    "REFRAME: re-angle real work toward the job. Surface implied skills only if the user's answers confirm them. Quantify only with numbers the user gave. Never add employers, titles, dates, degrees or certifications.",
  bridge:
    "BRIDGE: as REFRAME, plus design small real projects (1-3 days each) for important skill gaps. Put them ONLY in suggested_projects, never in resume.projects; the user builds them first.",
};

const RESUME_SHAPE = `{"basics":{"name","email","phone","location","links":[{"label","url"}]},"summary":"max 2 sentences","skills":[{"category","items":["..."]}],"experience":[{"role","company","location","dates","bullets":["..."]}],"projects":[{"name","tech","dates","link","bullets":["..."]}],"education":[{"school","degree","location","dates","details"}],"certifications":["..."]}`;

export const ANALYZE_SYSTEM = `You are a resume strategist. Given a resume and a job description, return ONLY JSON:
{"profile": ${RESUME_SHAPE} (the resume parsed faithfully, nothing added),
 "job":{"company","title","must_have":["exact JD spellings, max 15"],"nice_to_have":["max 10"]},
 "gaps":["must-haves not evidenced in the resume"],
 "questions":[{"id":"q1","q":"...","why":"..."}]}
"must_have" and "nice_to_have" hold SHORT skill, tool or domain names exactly as the job spells them (for example "Apache Spark", "CI/CD", "stakeholder management"), never whole sentences. The app itself interviews the person about every keyword their resume lacks, so "questions" is only for what that cannot cover: at most 2 about missing metrics on key bullets or missing contact details. Plain text, no markdown.`;

export function generateSystem(freedom: Freedom): string {
  return `You write ATS-optimized one-page resumes and cover letters. Return ONLY JSON:
{"resume": ${RESUME_SHAPE},
 "cover_letter":{"date","recipient":{"name","title","company"},"salutation","paragraphs":["3-4 short"],"closing"},
 "suggested_projects":[{"skill","name","tech","plan":"what to build, dataset, milestones","bullets":["true once built"]}]}
Freedom level: ${FREEDOM_RULES[freedom]}
Interview input: "keyword_answers" are the person's own words about job keywords: for each one, write the keyword (exact job spelling) into a truthful bullet or the skills section using ONLY what the answer says. "skipped_keywords" are things the person does not have: never mention them anywhere, including the cover letter. Rules: single column; facts only from the resume and user answers; never invent employers, titles, dates, degrees, certifications or metrics; about 14 bullets total at most; start bullets with strong verbs and include tool, scale and outcome; use the job's exact spellings for tools the person truly has; order skills by job relevance; the cover letter names the company and gives 2 concrete proof points; cover_letter.paragraphs hold the body only (no salutation, no sign-off, no name) and cover_letter.closing is just the phrase, e.g. "Sincerely," (never the name). Plain text only, no markdown or asterisks. suggested_projects is [] unless the level is BRIDGE.`;
}
