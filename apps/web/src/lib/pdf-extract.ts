import type { PDFDocumentProxy } from "pdfjs-dist";

/** Minimal shape of a pdf.js text item that we depend on. */
export interface TextPiece {
  str: string;
  /** Baseline y coordinate (transform[5]). */
  y: number;
  hasEOL?: boolean;
}

const OCR_THRESHOLD = 200;
export const OCR_MAX_PAGES = 4;

/** Group positioned text pieces into lines and tidy whitespace. */
export function assemblePageText(pieces: readonly TextPiece[]): string {
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;
  const flush = (): void => {
    const t = current.replace(/[ \t]+/g, " ").trim();
    if (t) lines.push(t);
    current = "";
  };
  for (const p of pieces) {
    if (lastY !== null && Math.abs(p.y - lastY) > 2.5) flush();
    current += p.str;
    lastY = p.y;
    if (p.hasEOL) {
      flush();
      lastY = null;
    }
  }
  flush();
  return lines.join("\n");
}

export function joinPages(pages: readonly string[]): string {
  return pages
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}

export function needsOcr(text: string): boolean {
  return text.replace(/\s+/g, "").length < OCR_THRESHOLD;
}

export interface PdfExtraction {
  text: string;
  pageCount: number;
}

export type ProgressFn = (message: string) => void;

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

export async function loadPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
}

export async function extractPdfText(file: File, onProgress?: ProgressFn): Promise<PdfExtraction> {
  const doc = await loadPdf(await file.arrayBuffer());
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    onProgress?.(`Reading page ${i}/${doc.numPages}`);
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const pieces: TextPiece[] = [];
    for (const item of content.items as PdfTextItemLike[]) {
      if (typeof item.str !== "string") continue;
      const piece: TextPiece = { str: item.str, y: item.transform?.[5] ?? 0 };
      if (item.hasEOL) piece.hasEOL = true;
      pieces.push(piece);
    }
    pages.push(assemblePageText(pieces));
  }
  const pageCount = doc.numPages;
  await doc.loadingTask.destroy();
  return { text: joinPages(pages), pageCount };
}
