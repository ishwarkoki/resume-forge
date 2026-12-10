import { z } from "zod";

/** LLM output is messy: lenient on shape (defaults), strict on types. */
const str = z.string().default("");
const strList = z.array(z.string()).default([]);

export const LinkSchema = z.object({ label: str, url: str });

export const BasicsSchema = z.object({
  name: str,
  email: str,
  phone: str,
  location: str,
  links: z.array(LinkSchema).default([]),
});

export const SkillGroupSchema = z.object({ category: str, items: strList });
export const ExperienceSchema = z.object({
  role: str,
  company: str,
  location: str,
  dates: str,
  bullets: strList,
});
export const ProjectSchema = z.object({
  name: str,
  tech: str,
  dates: str,
  link: str,
  bullets: strList,
});
export const EducationSchema = z.object({
  school: str,
  degree: str,
  location: str,
  dates: str,
  details: str,
});

export const ResumeSchema = z.object({
  basics: BasicsSchema.default({ name: "", email: "", phone: "", location: "", links: [] }),
  summary: str,
  skills: z.array(SkillGroupSchema).default([]),
  experience: z.array(ExperienceSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  education: z.array(EducationSchema).default([]),
  certifications: strList,
});

export const CoverLetterSchema = z.object({
  date: str,
  recipient: z
    .object({ name: str, title: str, company: str })
    .default({ name: "", title: "", company: "" }),
  salutation: z.string().default("Dear Hiring Manager,"),
  paragraphs: strList,
  closing: z.string().default("Sincerely,"),
});

export const JobSchema = z.object({
  company: str,
  title: str,
  must_have: strList,
  nice_to_have: strList,
});

export const QuestionSchema = z.object({
  id: str,
  q: z.string().min(1),
  why: str,
  /** Job keywords this question is about (empty for general questions). */
  keywords: strList,
});

export const AnalysisSchema = z.object({
  profile: ResumeSchema,
  job: JobSchema,
  gaps: strList,
  questions: z.array(QuestionSchema).default([]),
});

export const SuggestedProjectSchema = z.object({
  skill: str,
  name: str,
  tech: str,
  plan: str,
  bullets: strList,
});

export const GenerationSchema = z.object({
  resume: ResumeSchema,
  cover_letter: CoverLetterSchema,
  suggested_projects: z.array(SuggestedProjectSchema).default([]),
});

export const FreedomSchema = z.enum(["strict", "reframe", "bridge"]);

export type Link = z.infer<typeof LinkSchema>;
export type Resume = z.infer<typeof ResumeSchema>;
export type CoverLetter = z.infer<typeof CoverLetterSchema>;
export type Job = z.infer<typeof JobSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type SuggestedProject = z.infer<typeof SuggestedProjectSchema>;
export type Generation = z.infer<typeof GenerationSchema>;
export type Freedom = z.infer<typeof FreedomSchema>;
