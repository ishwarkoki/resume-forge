import { z } from "zod";
import type { Resume } from "./resume.ts";

/** Sections the user can reorder or hide. Contact details are always the header. */
export const SECTION_IDS = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
  "certifications",
] as const;
export const SectionIdSchema = z.enum(SECTION_IDS);
export type SectionId = z.infer<typeof SectionIdSchema>;

export const SECTION_TITLES: Readonly<Record<SectionId, string>> = {
  summary: "Summary",
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
};

export const TEMPLATE_IDS = ["classic", "harvard", "modern", "deedy"] as const;
export const TemplateIdSchema = z.enum(TEMPLATE_IDS);
export type TemplateId = z.infer<typeof TemplateIdSchema>;

export interface TemplateInfo {
  readonly id: TemplateId;
  readonly name: string;
  readonly blurb: string;
  readonly columns: 1 | 2;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  { id: "classic", name: "Classic", blurb: "Jake's style: serif, ruled headings.", columns: 1 },
  { id: "harvard", name: "Harvard", blurb: "Plain, centered, no rules. Very formal.", columns: 1 },
  { id: "modern", name: "Modern", blurb: "Clean sans-serif with an accent colour.", columns: 1 },
  {
    id: "deedy",
    name: "Deedy",
    blurb: "Two columns: skills and education on the side.",
    columns: 2,
  },
];

/** Which sections sit in the narrow side column of two-column templates. */
export const SIDE_SECTIONS: readonly SectionId[] = ["skills", "education", "certifications"];

export const DEFAULT_ORDER: readonly SectionId[] = SECTION_IDS;

/**
 * Accent colours for the name and section headings. Each is chosen to read at 4.5:1 or better on
 * white (enforced in tests) so a printed or scanned copy stays legible.
 */
export const ACCENTS = [
  { id: "ink", name: "Ink", hex: "#111111" },
  { id: "slate", name: "Slate", hex: "#334155" },
  { id: "blue", name: "Blue", hex: "#1d4ed8" },
  { id: "teal", name: "Teal", hex: "#0f766e" },
  { id: "green", name: "Green", hex: "#166534" },
  { id: "crimson", name: "Crimson", hex: "#b91c1c" },
  { id: "plum", name: "Plum", hex: "#7e22ce" },
] as const;
export type AccentColor = (typeof ACCENTS)[number]["id"];
/** "auto" keeps each template's own colour. */
export const AccentIdSchema = z.enum(["auto", ...ACCENTS.map((a) => a.id)] as [
  "auto",
  ...AccentColor[],
]);
export type AccentId = z.infer<typeof AccentIdSchema>;

/** Hex for an accent choice, or null when the template's own colour should be used. */
export function accentHex(id: AccentId | undefined): string | null {
  if (id === undefined || id === "auto") return null;
  return ACCENTS.find((a) => a.id === id)?.hex ?? null;
}

export const LayoutSchema = z.object({
  template: TemplateIdSchema.catch("classic"),
  accent: AccentIdSchema.catch("auto").optional(),
  /** Shrink spacing, then text (down to a readable floor) until the resume fits one page. */
  fit: z.boolean().catch(false).optional(),
  order: z.array(SectionIdSchema).catch([...DEFAULT_ORDER]),
  hidden: z.array(SectionIdSchema).catch([]),
});
export type Layout = z.infer<typeof LayoutSchema>;

export const DEFAULT_LAYOUT: Layout = {
  template: "classic",
  order: [...DEFAULT_ORDER],
  hidden: [],
};

/** Drops duplicates and appends any section missing from a stored order. */
export function normalizeOrder(order: readonly SectionId[]): SectionId[] {
  const seen = new Set<SectionId>();
  for (const id of order) seen.add(id);
  for (const id of DEFAULT_ORDER) seen.add(id);
  return [...seen];
}

const filled = (s: string): boolean => s.trim() !== "";

const experienceFilled = (e: Resume["experience"][number]): boolean =>
  [e.role, e.company, e.location, e.dates].some(filled) || e.bullets.some(filled);
const projectFilled = (p: Resume["projects"][number]): boolean =>
  [p.name, p.tech, p.dates, p.link].some(filled) || p.bullets.some(filled);
const educationFilled = (e: Resume["education"][number]): boolean =>
  [e.school, e.degree, e.location, e.dates, e.details].some(filled);

/** Removes entries the user added but never filled in, so they never reach an exported document. */
export function pruneBlankEntries(resume: Resume): Resume {
  return {
    ...resume,
    experience: resume.experience.filter(experienceFilled),
    projects: resume.projects.filter(projectFilled),
    education: resume.education.filter(educationFilled),
  };
}

export function sectionHasContent(resume: Resume, id: SectionId): boolean {
  switch (id) {
    case "summary":
      return filled(resume.summary);
    case "skills":
      return resume.skills.some((s) => s.items.some(filled));
    case "experience":
      return resume.experience.some(experienceFilled);
    case "projects":
      return resume.projects.some(projectFilled);
    case "education":
      return resume.education.some(educationFilled);
    case "certifications":
      return resume.certifications.some(filled);
  }
}

/** Sections to render, in the user's order, minus hidden and empty ones. */
export function visibleSections(resume: Resume, layout: Layout): SectionId[] {
  const hidden = new Set(layout.hidden);
  return normalizeOrder(layout.order).filter(
    (id) => !hidden.has(id) && sectionHasContent(resume, id),
  );
}

/** Returns a copy of `list` with the item at `from` moved to `to` (indices clamped). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const target = Math.max(0, Math.min(next.length - 1, to));
  const [item] = next.splice(from, 1);
  if (item === undefined) return next;
  next.splice(target, 0, item);
  return next;
}
