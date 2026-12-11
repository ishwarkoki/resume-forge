import { z } from "zod";
import type { Job, Resume } from "../schema/resume.ts";
import { extractFacts } from "../tighten/tighten.ts";

export const FieldRewriteSchema = z.object({ text: z.string() });

export const REWRITE_FIELD_SYSTEM = `You reword ONE line of a resume so it fits a target job better. Return ONLY JSON: {"text":"..."}
Rules:
- Same facts, different emphasis. Use the job's must-have and nice-to-have keywords only where the resume already supports them; never add a keyword the resume does not already show.
- Never add employers, dates, degrees, metrics, numbers, tools, technologies or claims. Keep every number, percentage, tool, employer and proper noun exactly as written.
- Resume style: strong past-tense verb first, no first person ("I", "my"), no markdown, no quotes, no bullet marker.
- A "bullet" is exactly one line of text. A "summary" is 2 to 3 sentences in one paragraph.
- Keep roughly the same length; do not pad.
- If the user gives an instruction, follow it, but the rules above always win.`;

export const IMPROVE_FIELD_SYSTEM = `You reword ONE line of a resume so it reads clearer and stronger. Return ONLY JSON: {"text":"..."}
Rules:
- Same facts, clearer wording.
- Never add employers, dates, degrees, metrics, numbers, tools, technologies or claims. Keep every number, percentage, tool, employer and proper noun exactly as written.
- Resume style: strong past-tense verb first, no first person ("I", "my"), no markdown, no quotes, no bullet marker.
- A "bullet" is exactly one line of text. A "summary" is 2 to 3 sentences in one paragraph.
- Keep roughly the same length; do not pad.
- If the user gives an instruction, follow it, but the rules above always win.`;

/** True when the job carries nothing to tailor to (a resume built without a job description). */
function hasNoJob(job: Job): boolean {
  return !job.title && !job.company && job.must_have.length === 0 && job.nice_to_have.length === 0;
}

export function rewriteFieldPrompt(a: {
  kind: "summary" | "bullet";
  text: string;
  resume: Resume;
  job: Job;
  instruction?: string;
}): { system: string; user: string } {
  const { resume, job } = a;
  const skills = resume.skills
    .map((s) => `${s.category}: ${s.items.join(", ")}`.trim())
    .filter((s) => s !== ":");
  const experience = resume.experience.map((e) => `${e.role} at ${e.company} (${e.dates})`);
  const projects = resume.projects.map((p) => `${p.name} (${p.tech})`);
  const noJob = hasNoJob(job);
  const parts = [
    `FIELD KIND: ${a.kind}`,
    `FIELD TEXT:\n${a.text}`,
    ...(noJob
      ? []
      : [
          `JOB: ${job.title}${job.company ? ` at ${job.company}` : ""}`,
          `MUST HAVE: ${job.must_have.join(", ") || "(none)"}`,
          `NICE TO HAVE: ${job.nice_to_have.join(", ") || "(none)"}`,
        ]),
    `RESUME CONTEXT (the only facts you may rely on):`,
    `Summary: ${resume.summary}`,
    `Skills: ${skills.join("; ")}`,
    `Experience: ${experience.join("; ")}`,
    `Projects: ${projects.join("; ")}`,
    `Education: ${resume.education.map((e) => `${e.degree}, ${e.school}`).join("; ")}`,
  ];
  const instruction = a.instruction?.trim();
  if (instruction) parts.push(`USER INSTRUCTION: ${instruction}`);
  return { system: noJob ? IMPROVE_FIELD_SYSTEM : REWRITE_FIELD_SYSTEM, user: parts.join("\n") };
}

function resumeText(resume: Resume): string {
  const { basics, skills, experience, projects, education } = resume;
  return [
    basics.name,
    resume.summary,
    ...skills.flatMap((s) => [s.category, ...s.items]),
    ...experience.flatMap((e) => [e.role, e.company, e.location, e.dates, ...e.bullets]),
    ...projects.flatMap((p) => [p.name, p.tech, p.dates, p.link, ...p.bullets]),
    ...education.flatMap((e) => [e.school, e.degree, e.location, e.dates, e.details]),
    ...resume.certifications,
  ].join("\n");
}

export type FieldRewriteCheck = { ok: true } | { ok: false; reason: string };

/**
 * Accepts a rewording only if it keeps every number and named thing of the original and adds none
 * that the resume doesn't already contain. Unlike tighten, it need not be shorter.
 */
export function checkFieldRewrite(
  original: string,
  rewrite: string,
  resume: Resume,
): FieldRewriteCheck {
  const before = original.trim();
  const after = rewrite.trim();
  if (!after) return { ok: false, reason: "Empty rewrite." };
  if (after.includes("\n")) return { ok: false, reason: "Spans several lines." };
  if (/^["'`“‘]|["'`”’]$|^(?:[-*•]|\d+[.)])\s|\*\*/.test(after)) {
    return { ok: false, reason: "Contains quotes, markdown or bullet markers." };
  }
  if (after.length > before.length * 1.3 + 20) return { ok: false, reason: "Too long." };

  const need = extractFacts(before);
  const have = extractFacts(after, true);
  for (const n of need.numbers) {
    if (!have.numbers.has(n)) return { ok: false, reason: `Dropped the number ${n}.` };
  }
  for (const n of need.names) {
    if (!have.names.has(n)) return { ok: false, reason: `Dropped "${n}".` };
  }
  const known = extractFacts(resumeText(resume), true);
  const own = extractFacts(before, true);
  for (const n of have.numbers) {
    if (!own.numbers.has(n) && !known.numbers.has(n)) {
      return { ok: false, reason: `Added the number ${n}.` };
    }
  }
  for (const n of extractFacts(after).names) {
    if (!own.names.has(n) && !known.names.has(n)) return { ok: false, reason: `Added "${n}".` };
  }
  return { ok: true };
}
