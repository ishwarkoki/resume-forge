import { z } from "zod";
import { CoverLetterSchema, JobSchema, QuestionSchema, ResumeSchema } from "../schema/resume.ts";

/** Field paths, same style as rewrite/fields ids:
 * "summary" | "basics.{name|email|phone|location}"
 * | "experience.N.{role|company|location|dates}" | "projects.N.{name|tech|dates|link}"
 * | "education.N.{school|degree|location|dates|details}"
 * | "{experience|projects}.N.bullets.M" | "skills.N.items" (comma-joined) | "certifications.N" */
export type FieldPath = string;
/** "experience.N" | "projects.N" | "education.N" */
export type EntryKey = string;

export const NoteFlagSchema = z.object({
  id: z.string(), // "flag-1".. stable within one extraction
  kind: z.enum(["unsupported_value", "dropped_line", "dropped_skill"]),
  /** Field path (unsupported_value), entry key (dropped_line), "skills" (dropped_skill). */
  path: z.string(),
  /** What the model wrote that we removed, so the user can restore it if it is true. */
  value: z.string(),
  message: z.string(),
});
export const NoteQuestionSchema = z.object({
  id: z.string(), // "note-1".. never collides with "kw-N" / "qN"
  /** missing: an empty fact field, answered by typing into that field (no answer stored).
   *  no_bullets: an entry without lines; the answer becomes its bullets (user's own words).
   *  vague: optional; the answer is extra material for that bullet. model: model's own question. */
  kind: z.enum(["missing", "no_bullets", "vague", "model"]),
  path: z.string(), // field path (missing), entry key (no_bullets), bullet path (vague), "" (model)
  q: z.string(),
  placeholder: z.string().default(""),
  optional: z.boolean(),
});
/** Raw model reply to the extraction prompt. */
export const NotesExtractionSchema = z.object({
  profile: ResumeSchema.prefault({}),
  job: JobSchema.prefault({}),
  questions: z.array(QuestionSchema).default([]),
  unplaced: z.array(z.string()).default([]),
});
/** What the Review step shows: verified, never containing an unchecked fact. */
export const BuildExtractionSchema = z.object({
  profile: ResumeSchema,
  job: JobSchema.nullable(), // null when no JD was given
  flags: z.array(NoteFlagSchema).default([]),
  questions: z.array(NoteQuestionSchema).default([]),
  keywordQuestions: z.array(QuestionSchema).default([]), // planKeywordQuestions, JD only
});
export const PolishResponseSchema = z.object({
  edits: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
  summary: z.string().default(""),
  skills: z
    .array(z.object({ category: z.string().default(""), items: z.array(z.string()).default([]) }))
    .default([]),
  cover_letter: CoverLetterSchema.nullable().default(null),
});
export type NoteFlag = z.infer<typeof NoteFlagSchema>;
export type NoteQuestion = z.infer<typeof NoteQuestionSchema>;
export type NotesExtraction = z.infer<typeof NotesExtractionSchema>;
export type BuildExtraction = z.infer<typeof BuildExtractionSchema>;
export type PolishResponse = z.infer<typeof PolishResponseSchema>;
