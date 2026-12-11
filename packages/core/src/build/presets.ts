import { z } from "zod";
import type { SectionId } from "../schema/layout.ts";

export const PRESET_IDS = ["student", "career_change", "experienced"] as const;
export const PresetIdSchema = z.enum(PRESET_IDS);
export type PresetId = z.infer<typeof PresetIdSchema>;
export const DEFAULT_PRESET: PresetId = "experienced";

/** Certifications are never hidden: empty sections do not render, so awards show only when present. */
export const SECTION_PRESETS: Readonly<
  Record<PresetId, { label: string; order: readonly SectionId[]; hidden: readonly SectionId[] }>
> = {
  student: {
    label: "Student or new grad",
    order: ["education", "projects", "experience", "skills", "certifications", "summary"],
    hidden: ["summary"],
  },
  career_change: {
    label: "Changing careers",
    order: ["summary", "skills", "projects", "experience", "education", "certifications"],
    hidden: [],
  },
  experienced: {
    label: "Experienced",
    order: ["summary", "experience", "skills", "education", "projects", "certifications"],
    hidden: ["projects"],
  },
};

export function presetLayout(id: PresetId): { order: SectionId[]; hidden: SectionId[] } {
  const p = SECTION_PRESETS[id];
  return { order: [...p.order], hidden: [...p.hidden] };
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((x) => b.includes(x));

/** The preset whose order and hidden set match exactly, else "custom". */
export function presetFor(
  order: readonly SectionId[],
  hidden: readonly SectionId[],
): PresetId | "custom" {
  for (const id of PRESET_IDS) {
    const p = SECTION_PRESETS[id];
    if (p.order.length === order.length && p.order.every((s, i) => order[i] === s)) {
      if (sameSet(p.hidden, hidden)) return id;
    }
  }
  return "custom";
}
