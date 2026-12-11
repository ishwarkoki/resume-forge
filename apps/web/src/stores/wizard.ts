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
  type SectionId,
  type SuggestedProject,
} from "@resume-forge/core";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeLocalStorage, STORAGE_KEYS } from "@/lib/storage.ts";

const STEPS = ["resume", "job", "key", "interview", "editor"] as const;
const BUILD_STEPS = ["notes", "sections", "key", "review", "editor"] as const;
type TailorStep = (typeof STEPS)[number];
type BuildStep = (typeof BUILD_STEPS)[number];
export type Step = TailorStep | BuildStep;
const StepSchema = z.enum([...STEPS, "notes", "sections", "review"]);

const TrackSchema = z.enum(["tailor", "build"]);
export type Track = z.infer<typeof TrackSchema>;
export const TRACK_STEPS: Readonly<Record<Track, readonly Step[]>> = {
  tailor: STEPS,
  build: BUILD_STEPS,
};

export type DocTab = "resume" | "cover";

const PersistedWizardSchema = z.object({
  step: StepSchema.catch("resume"),
  track: TrackSchema.catch("tailor"),
  /** Which flow produced the resume in the editor (null for state saved before tracks existed). */
  origin: TrackSchema.nullable().catch(null),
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
  /** Switches track and jumps to its first step; no-op when already on it. */
  setTrack: (t: Track) => void;
  /** Editor handoff for the build track. */
  loadBuiltResume: (a: {
    resume: Resume;
    coverLetter: CoverLetter | null;
    job: Job | null;
    order: SectionId[];
    hidden: SectionId[];
  }) => void;
  /** Tailor bridge: starts the tailor track from the built resume's text. */
  startTailorFrom: (text: string, jobText?: string) => void;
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
  track: "tailor",
  origin: null,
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
      setTrack: (track) => {
        set((s) => {
          if (s.track === track) return s;
          const first = TRACK_STEPS[track][0];
          return first ? { track, step: first } : s;
        });
      },
      loadBuiltResume: ({ resume, coverLetter, job, order, hidden }) => {
        set((s) => ({
          resume,
          coverLetter: coverLetter ?? CoverLetterSchema.parse({}),
          job,
          origin: "build",
          suggestedProjects: [],
          addedProjects: [],
          layout: { ...s.layout, order, hidden },
          resumeRev: s.resumeRev + 1,
        }));
      },
      startTailorFrom: (text, jobText) => {
        set((s) => ({
          resumeText: text,
          fileName: "",
          usedOcr: false,
          analysis: null,
          answers: {},
          skippedKeywords: [],
          jobText: jobText ?? s.jobText,
          track: "tailor",
          step: "job",
        }));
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
          origin: "tailor",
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
        track: s.track,
        origin: s.origin,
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
