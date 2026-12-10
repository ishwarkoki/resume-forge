import {
  coverLetterToTex,
  resumeToTex,
  type CoverLetter,
  type Layout,
  type Resume,
} from "@resume-forge/core";
import { renderPdf } from "@/features/pdf/render.ts";
import { downloadBlob, downloadText, safeFilename } from "@/lib/download.ts";

export type DocKind = "resume" | "cover";

export function baseFilename(resume: Resume, kind: DocKind): string {
  const name = safeFilename(resume.basics.name, "resume");
  return kind === "resume" ? `${name}_Resume` : `${name}_Cover_Letter`;
}

export function buildTex(
  kind: DocKind,
  resume: Resume,
  letter: CoverLetter,
  layout?: Layout,
): string {
  return kind === "resume" ? resumeToTex(resume, layout) : coverLetterToTex(resume, letter);
}

export function buildJson(resume: Resume, letter: CoverLetter, layout?: Layout): string {
  return JSON.stringify(
    layout ? { resume, cover_letter: letter, layout } : { resume, cover_letter: letter },
    null,
    2,
  );
}

export function downloadTex(
  kind: DocKind,
  resume: Resume,
  letter: CoverLetter,
  layout?: Layout,
): void {
  downloadText(
    `${baseFilename(resume, kind)}.tex`,
    buildTex(kind, resume, letter, layout),
    "application/x-tex",
  );
}

export function downloadJson(resume: Resume, letter: CoverLetter, layout?: Layout): void {
  downloadText(
    `${safeFilename(resume.basics.name, "resume")}_Resume_Forge.json`,
    buildJson(resume, letter, layout),
    "application/json",
  );
}

/**
 * Builds the PDF in the browser and saves it directly. There is no print dialog, so no browser
 * header or footer (date, URL, page numbers) ever ends up on the page.
 */
export async function downloadPdf(
  kind: DocKind,
  resume: Resume,
  letter: CoverLetter,
  layout: Layout,
): Promise<void> {
  const { blob } = await renderPdf(kind, resume, letter, layout);
  downloadBlob(`${baseFilename(resume, kind)}.pdf`, blob);
}
