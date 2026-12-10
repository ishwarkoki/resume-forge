import {
  normalizeCoverLetter,
  pruneBlankEntries,
  type CoverLetter,
  type Layout,
  type Resume,
} from "@resume-forge/core";
import { createElement } from "react";
import { countPdfPages } from "./pages.ts";
import { simplifyDeep } from "./text.ts";
import { FIT_SCALES, themeFor } from "./theme.ts";

export type PdfKind = "resume" | "cover";

/** "off": fitting not requested. "fits": one page. "overflow": still over one page at the floor. */
export type FitState = "off" | "fits" | "overflow";

export interface PdfResult {
  blob: Blob;
  /** Characters the built-in PDF fonts can't show; they were simplified or dropped. */
  lost: string[];
  /** Page count, or null if it could not be read. */
  pages: number | null;
  fit: FitState;
  /** Body text size actually used, in pt. */
  bodyPt: number;
}

/**
 * Builds the PDF in the browser. The library and templates are loaded on demand so they stay out
 * of the initial bundle. Output is real, selectable text with no browser header or footer.
 * With `layout.fit`, a resume is shrunk (spacing first, text down to a readable floor) until it
 * fits one page; the preview and the download use this same function, so they always match.
 */
export async function renderPdf(
  kind: PdfKind,
  resume: Resume,
  letter: CoverLetter,
  layout: Layout,
): Promise<PdfResult> {
  const [lib, docs] = await Promise.all([import("@react-pdf/renderer"), import("./documents.tsx")]);
  // Never hyphenate normal words, but let pathological ones (long URLs, tokens) wrap instead of
  // running off the page.
  lib.Font.registerHyphenationCallback((word) =>
    word.length > 28 ? (word.match(/[\s\S]{1,18}/g) ?? [word]) : [word],
  );
  const clean = simplifyDeep({
    resume: pruneBlankEntries(resume),
    // Drop any sign-off or name the model wrote into the body; the layout adds them exactly once.
    letter: normalizeCoverLetter(letter, resume.basics.name),
  });

  const build = async (scale: number) => {
    const element =
      kind === "resume"
        ? createElement(docs.ResumeDocument, { resume: clean.value.resume, layout, scale })
        : createElement(docs.CoverLetterDocument, {
            resume: clean.value.resume,
            letter: clean.value.letter,
            layout,
          });
    const blob = await lib.pdf(element as Parameters<typeof lib.pdf>[0]).toBlob();
    const pages = countPdfPages(new Uint8Array(await blob.arrayBuffer()));
    return { blob, pages, scale };
  };
  const finish = (r: Awaited<ReturnType<typeof build>>, fit: FitState): PdfResult => ({
    blob: r.blob,
    lost: clean.lost,
    pages: r.pages,
    fit,
    bodyPt: themeFor(layout, r.scale).body,
  });

  const first = await build(1);
  if (kind !== "resume" || !layout.fit) return finish(first, "off");
  if (first.pages === null || first.pages <= 1) return finish(first, "fits");

  // Over one page: find the largest scale that fits. Page count only falls as the scale does.
  const smallest = await build(FIT_SCALES[FIT_SCALES.length - 1] ?? 1);
  if (smallest.pages === null || smallest.pages > 1) return finish(smallest, "overflow");
  let best = smallest;
  let lo = 1;
  let hi = FIT_SCALES.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = await build(FIT_SCALES[mid] ?? 1);
    if (r.pages !== null && r.pages <= 1) {
      best = r;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return finish(best, "fits");
}
