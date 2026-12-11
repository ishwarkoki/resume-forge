/** Longest notes (and job posting, at half) we send; the rest is cut. */
export const NOTES_MAX_CHARS = 24_000;
const JOB_MAX_CHARS = 12_000;

const RESUME_SHAPE = `{"basics":{"name","email","phone","location","links":[{"label","url"}]},"summary":"","skills":[{"category","items":["..."]}],"experience":[{"role","company","location","dates","bullets":["..."]}],"projects":[{"name","tech","dates","link","bullets":["..."]}],"education":[{"school","degree","location","dates","details"}],"certifications":["..."]}`;

export const EXTRACT_NOTES_SYSTEM = `You turn a person's own notes into resume data. Return ONLY JSON:
{"profile": ${RESUME_SHAPE},
 "job":{"company","title","must_have":["max 15"],"nice_to_have":["max 10"]},
 "questions":[{"id":"q1","q":"...","why":"..."}],
 "unplaced":["note lines you could not place"]}
Rules:
- Copy facts AS WRITTEN: names, schools, titles, places and dates. "summer 2024" stays "summer 2024". Never expand an abbreviation ("UT Austin" stays "UT Austin"). Never work out dates from a duration ("2 years" gives no dates).
- Never fill a field the notes do not state: leave it "". Do not guess employers, dates, degrees, locations, emails, phone numbers or links.
- One bullet per thing the notes say the person did, in their own words, lightly cleaned. Add no metrics, tools, outcomes, seniority or adjectives that the notes do not contain.
- Volunteering, clubs and leadership go in "experience" (role as written). Awards and certificates go in "certifications". Class and personal projects go in "projects".
- "summary" is "" unless the notes contain a self-description. "skills" holds only skills the notes name.
- "unplaced": note lines that fit nowhere, copied verbatim (at most 5). "questions": at most 2, only when something important is missing.
- "job": only when a JOB DESCRIPTION is given: short skill, tool or domain names spelled as the job spells them. Otherwise leave it empty: {"company":"","title":"","must_have":[],"nice_to_have":[]}.
Plain text only, no markdown.`;

const clip = (s: string, max: number): string => (s.length > max ? s.slice(0, max) : s);

export function extractNotesPrompt(
  notes: string,
  jobText?: string,
): { system: string; user: string } {
  let user = `NOTES:\n${clip(notes.trim(), NOTES_MAX_CHARS)}`;
  const job = jobText?.trim() ?? "";
  if (job) user += `\n\nJOB DESCRIPTION:\n${clip(job, JOB_MAX_CHARS)}`;
  return { system: EXTRACT_NOTES_SYSTEM, user };
}
