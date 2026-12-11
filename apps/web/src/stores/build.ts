import {
  BuildExtractionSchema,
  DEFAULT_PRESET,
  PresetIdSchema,
  SectionIdSchema,
  presetFor,
  presetLayout,
  removeBullet as removeBulletAt,
  setField as setFieldAt,
  type BuildExtraction,
  type EntryKey,
  type FieldPath,
  type PresetId,
  type Resume,
  type SectionId,
} from "@resume-forge/core";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeLocalStorage, STORAGE_KEYS } from "@/lib/storage.ts";

const DEFAULT_LAYOUT_PARTS = presetLayout(DEFAULT_PRESET);

const PersistedBuildSchema = z.object({
  notes: z.string().catch(""),
  preset: z.union([PresetIdSchema, z.literal("custom")]).catch(DEFAULT_PRESET),
  order: z.array(SectionIdSchema).catch(DEFAULT_LAYOUT_PARTS.order),
  hidden: z.array(SectionIdSchema).catch(DEFAULT_LAYOUT_PARTS.hidden),
  jobOpen: z.boolean().catch(false),
  jobText: z.string().catch(""),
  extraction: BuildExtractionSchema.nullable().catch(null),
  answers: z.record(z.string(), z.string()).catch({}),
  blanks: z.array(z.string()).catch([]),
  removed: z.array(z.string()).catch([]),
  dismissed: z.array(z.string()).catch([]),
  skippedKeywords: z.array(z.string()).catch([]),
});

type Persisted = z.infer<typeof PersistedBuildSchema>;

export interface BuildState extends Persisted {
  setNotes: (t: string) => void;
  setPreset: (id: PresetId) => void;
  setSections: (order: SectionId[], hidden: SectionId[]) => void;
  setJobOpen: (o: boolean) => void;
  setJobText: (t: string) => void;
  /** Resets everything that belonged to the previous extraction. */
  setExtraction: (e: BuildExtraction) => void;
  setField: (path: FieldPath, value: string) => void;
  removeBullet: (path: FieldPath) => void;
  addBullet: (entry: EntryKey) => void;
  toggleBlank: (path: FieldPath) => void;
  toggleRemoved: (entry: EntryKey) => void;
  dismissFlag: (id: string) => void;
  setAnswer: (id: string, v: string) => void;
  setKeywordSkipped: (k: string, skipped: boolean) => void;
  reset: () => void;
}

const initial: Persisted = {
  notes: "",
  preset: DEFAULT_PRESET,
  order: DEFAULT_LAYOUT_PARTS.order,
  hidden: DEFAULT_LAYOUT_PARTS.hidden,
  jobOpen: false,
  jobText: "",
  extraction: null,
  answers: {},
  blanks: [],
  removed: [],
  dismissed: [],
  skippedKeywords: [],
};

function toggle(list: readonly string[], v: string): string[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function withProfile(s: Persisted, fn: (p: Resume) => Resume): Partial<Persisted> {
  if (!s.extraction) return {};
  return { extraction: { ...s.extraction, profile: fn(s.extraction.profile) } };
}

/** Appends an empty line to an experience or project entry. */
function appendBullet(p: Resume, entry: EntryKey): Resume {
  const m = /^(experience|projects)\.(\d+)$/.exec(entry);
  if (!m) return p;
  const key = m[1] === "experience" ? "experience" : "projects";
  const i = Number(m[2]);
  const list = p[key];
  if (i >= list.length) return p;
  return { ...p, [key]: list.map((e, n) => (n === i ? { ...e, bullets: [...e.bullets, ""] } : e)) };
}

export const useBuild = create<BuildState>()(
  persist(
    (set) => ({
      ...initial,
      setNotes: (notes) => {
        set({ notes });
      },
      setPreset: (id) => {
        set({ preset: id, ...presetLayout(id) });
      },
      setSections: (order, hidden) => {
        set({ order, hidden, preset: presetFor(order, hidden) });
      },
      setJobOpen: (jobOpen) => {
        set({ jobOpen });
      },
      setJobText: (jobText) => {
        set({ jobText });
      },
      setExtraction: (extraction) => {
        set({
          extraction,
          answers: {},
          blanks: [],
          removed: [],
          dismissed: [],
          skippedKeywords: [],
        });
      },
      setField: (path, value) => {
        set((s) => withProfile(s, (p) => setFieldAt(p, path, value)));
      },
      removeBullet: (path) => {
        set((s) => withProfile(s, (p) => removeBulletAt(p, path)));
      },
      addBullet: (entry) => {
        set((s) => withProfile(s, (p) => appendBullet(p, entry)));
      },
      toggleBlank: (path) => {
        set((s) => ({ blanks: toggle(s.blanks, path) }));
      },
      toggleRemoved: (entry) => {
        set((s) => ({ removed: toggle(s.removed, entry) }));
      },
      dismissFlag: (id) => {
        set((s) => (s.dismissed.includes(id) ? s : { dismissed: [...s.dismissed, id] }));
      },
      setAnswer: (id, v) => {
        set((s) => ({ answers: { ...s.answers, [id]: v } }));
      },
      setKeywordSkipped: (k, skipped) => {
        set((s) => {
          const rest = s.skippedKeywords.filter((x) => x.toLowerCase() !== k.toLowerCase());
          return { skippedKeywords: skipped ? [...rest, k] : rest };
        });
      },
      reset: () => {
        set({ ...initial });
      },
    }),
    {
      name: STORAGE_KEYS.build,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (s): Persisted => ({
        notes: s.notes,
        preset: s.preset,
        order: s.order,
        hidden: s.hidden,
        jobOpen: s.jobOpen,
        jobText: s.jobText,
        extraction: s.extraction,
        answers: s.answers,
        blanks: s.blanks,
        removed: s.removed,
        dismissed: s.dismissed,
        skippedKeywords: s.skippedKeywords,
      }),
      merge: (persisted, current) => {
        const parsed = PersistedBuildSchema.safeParse(persisted);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
