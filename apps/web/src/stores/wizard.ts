import {
  AnalysisSchema,
  normalizeCoverLetter,
  CoverLetterSchema,
  FreedomSchema,
  DEFAULT_LAYOUT,
  JobSchema,
  LayoutSchema,
  ResumeSchema,
  SuggestedProjectSchema,
  type Analysis,
  type CoverLetter,
  type Freedom,
  type Generation,
  type Job,
  type Layout,
  type Resume,
  type SuggestedProject,
} from "@resume-forge/core";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeLocalStorage, STORAGE_KEYS } from "@/lib/storage.ts";

export const STEPS = ["resume", "job", "key", "interview", "editor"] as const;
export type Step = (typeof STEPS)[number];
const StepSchema = z.enum(STEPS);

export type DocTab = "resume" | "cover";

const PersistedWizardSchema = z.object({
  step: StepSchema.catch("resume"),
  resumeText: z.string().catch(""),
  fileName: z.string().catch(""),
  usedOcr: z.boolean().catch(false),
  jobText: z.string().catch(""),
  analysis: AnalysisSchema.nullable().catch(null),
  answers: z.record(z.string(), z.string()).catch({}),
  /** Job keywords the user said they do not have (honest gaps): never written into the resume. */
  skippedKeywords: z.array(z.string()).catch([]),
  freedom: FreedomSchema.catch("reframe"),
  resume: ResumeSchema.nullable().catch(null),
  coverLetter: CoverLetterSchema.nullable().catch(null),
  job: JobSchema.nullable().catch(null),
  suggestedProjects: z.array(SuggestedProjectSchema).catch([]),
  addedProjects: z.array(z.string()).catch([]),
  layout: LayoutSchema.catch(DEFAULT_LAYOUT),
});

type Persisted = z.infer<typeof PersistedWizardSchema>;

export interface WizardState extends Persisted {
  /** Bumped when the resume is changed from outside the form (forces the form to reload). */
  resumeRev: number;
  setStep: (s: Step) => void;
  setResumeSource: (text: string, fileName: string, usedOcr: boolean) => void;
  setResumeText: (text: string) => void;
  clearResumeFile: () => void;
  setJobText: (t: string) => void;
  setAnalysis: (a: Analysis) => void;
  setAnswer: (id: string, value: string) => void;
  setKeywordSkipped: (keyword: string, skipped: boolean) => void;
  setFreedom: (f: Freedom) => void;
  setGeneration: (g: Generation, job: Job | null) => void;
  setResume: (r: Resume) => void;
  setCoverLetter: (c: CoverLetter) => void;
  /** Swaps the whole resume (e.g. AI edits, undo) and reloads the form from it. */
  replaceResume: (r: Resume) => void;
  setLayout: (patch: Partial<Layout>) => void;
  addSuggestedProject: (p: SuggestedProject) => void;
  reset: () => void;
}

const initial: Persisted & { resumeRev: number } = {
  step: "resume",
  resumeText: "",
  fileName: "",
  usedOcr: false,
  jobText: "",
  analysis: null,
  answers: {},
  skippedKeywords: [],
  freedom: "reframe",
  resume: null,
  coverLetter: null,
  job: null,
  suggestedProjects: [],
  addedProjects: [],
  layout: DEFAULT_LAYOUT,
  resumeRev: 0,
};

export const PERSONAL_PROJECT_TAG = "(personal project)";

export function projectToResumeEntry(p: SuggestedProject): Resume["projects"][number] {
  const name = p.name.includes(PERSONAL_PROJECT_TAG) ? p.name : `${p.name} ${PERSONAL_PROJECT_TAG}`;
  return { name, tech: p.tech, dates: "", link: "", bullets: p.bullets };
}

export const useWizard = create<WizardState>()(
  persist(
    (set) => ({
      ...initial,
      setStep: (step) => {
        set({ step });
      },
      setResumeSource: (resumeText, fileName, usedOcr) => {
        set({ resumeText, fileName, usedOcr });
      },
      setResumeText: (resumeText) => {
        set({ resumeText });
      },
      clearResumeFile: () => {
        set({ fileName: "", usedOcr: false });
      },
      setJobText: (jobText) => {
        set({ jobText });
      },
      setAnalysis: (analysis) => {
        // Answers and skips belong to the previous analysis's questions: never reuse their ids.
        set({ analysis, answers: {}, skippedKeywords: [] });
      },
      setKeywordSkipped: (keyword, skipped) => {
        set((s) => {
          const rest = s.skippedKeywords.filter((k) => k.toLowerCase() !== keyword.toLowerCase());
          return { skippedKeywords: skipped ? [...rest, keyword] : rest };
        });
      },
      setAnswer: (id, value) => {
        set((s) => ({ answers: { ...s.answers, [id]: value } }));
      },
      setFreedom: (freedom) => {
        set({ freedom });
      },
      setGeneration: (g, job) => {
        set((s) => ({
          resume: g.resume,
          coverLetter: normalizeCoverLetter(g.cover_letter, g.resume.basics.name),
          suggestedProjects: g.suggested_projects,
          addedProjects: [],
          job,
          // Sections hidden for a previous job must not silently vanish from a new resume.
          layout: { ...s.layout, hidden: [] },
          resumeRev: s.resumeRev + 1,
        }));
      },
      setResume: (resume) => {
        set({ resume });
      },
      replaceResume: (resume) => {
        set((s) => ({ resume, resumeRev: s.resumeRev + 1 }));
      },
      setCoverLetter: (coverLetter) => {
        set({ coverLetter });
      },
      setLayout: (patch) => {
        set((s) => ({ layout: { ...s.layout, ...patch } }));
      },
      addSuggestedProject: (p) => {
        set((s) => {
          if (!s.resume || s.addedProjects.includes(p.name)) return s;
          return {
            resume: { ...s.resume, projects: [...s.resume.projects, projectToResumeEntry(p)] },
            addedProjects: [...s.addedProjects, p.name],
            resumeRev: s.resumeRev + 1,
          };
        });
      },
      reset: () => {
        set({ ...initial });
      },
    }),
    {
      name: STORAGE_KEYS.wizard,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (s): Persisted => ({
        step: s.step,
        resumeText: s.resumeText,
        fileName: s.fileName,
        usedOcr: s.usedOcr,
        jobText: s.jobText,
        analysis: s.analysis,
        answers: s.answers,
        skippedKeywords: s.skippedKeywords,
        freedom: s.freedom,
        resume: s.resume,
        coverLetter: s.coverLetter,
        job: s.job,
        suggestedProjects: s.suggestedProjects,
        addedProjects: s.addedProjects,
        layout: s.layout,
      }),
      merge: (persisted, current) => {
        const parsed = PersistedWizardSchema.safeParse(persisted);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
