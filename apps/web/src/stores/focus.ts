import type { SectionId } from "@resume-forge/core";
import { create } from "zustand";
import type { DocTab } from "./wizard.ts";

/** Asks the editor to reveal and focus one form field (not persisted). */
interface FocusRequest {
  fieldId: string;
  /** Zero-based line to select inside a multi-line field (a single bullet). */
  line?: number | undefined;
  /** Distinguishes repeated requests for the same field. */
  nonce: number;
  tab: DocTab;
}

/** What the mounted resume form lets other parts of the app do to it. */
interface FormBridge {
  /**
   * Replaces a summary, or one line of a multi-line field, and keeps the form (the source of
   * truth while it is mounted) in sync. Returns false when the field no longer exists.
   */
  applyText: (
    fieldId: string,
    line: number | undefined,
    text: string,
    original?: string,
  ) => boolean;
}

interface FocusState {
  request: FocusRequest | null;
  bridge: FormBridge | null;
  requestFocus: (fieldId: string, line?: number) => void;
  /** Called by the form once it has handled the request with this nonce. */
  settle: (nonce: number) => void;
  setBridge: (bridge: FormBridge | null) => void;
}

let nonce = 0;

export const useFocusRequest = create<FocusState>()((set) => ({
  request: null,
  bridge: null,
  requestFocus: (fieldId, line) => {
    set({ request: { fieldId, line, nonce: ++nonce, tab: "resume" } });
  },
  settle: (n) => {
    set((s) => (s.request?.nonce === n ? { request: null } : s));
  },
  setBridge: (bridge) => {
    set({ bridge });
  },
}));

/** The element id the form gives a field (matches fields.tsx and ResumeForm.tsx). */
export const fieldElementId = (fieldId: string): string =>
  fieldId.startsWith(SECTION_PREFIX)
    ? `section-${fieldId.slice(SECTION_PREFIX.length)}`
    : `f-${fieldId.replaceAll(".", "-")}`;

/** Focus-request id that targets a whole section card (used for preview headings). */
const SECTION_PREFIX = "section:";
export const sectionFieldId = (section: SectionId | "contact"): string =>
  `${SECTION_PREFIX}${section}`;

const SECTION_PREFIXES: Record<string, SectionId> = {
  summary: "summary",
  skills: "skills",
  experience: "experience",
  projects: "projects",
  education: "education",
  certifications: "certifications",
};

/** The resume section a field lives in, or null for Contact (which is never hidden). */
export function sectionOfField(fieldId: string): SectionId | null {
  if (fieldId.startsWith(SECTION_PREFIX)) {
    return SECTION_PREFIXES[fieldId.slice(SECTION_PREFIX.length)] ?? null;
  }
  return SECTION_PREFIXES[fieldId.split(".")[0] ?? ""] ?? null;
}
