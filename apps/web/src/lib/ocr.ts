import { joinPages, loadPdf, OCR_MAX_PAGES, type ProgressFn } from "./pdf-extract.ts";

/** OCR a scanned PDF (first OCR_MAX_PAGES pages). tesseract.js is lazy-loaded. */
export async function ocrPdf(file: File, onProgress?: ProgressFn): Promise<string> {
  const doc = await loadPdf(await file.arrayBuffer());
  const total = Math.min(doc.numPages, OCR_MAX_PAGES);
  onProgress?.("Loading OCR engine");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  const pages: string[] = [];
  try {
    for (let i = 1; i <= total; i++) {
      onProgress?.(`OCR page ${i}/${total}`);
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const canvasContext = canvas.getContext("2d");
      if (!canvasContext) throw new Error("Canvas is not available in this browser.");
      await page.render({ canvasContext, canvas, viewport }).promise;
      const { data } = await worker.recognize(canvas);
      pages.push(data.text);
    }
  } finally {
    await worker.terminate();
    await doc.loadingTask.destroy();
  }
  return joinPages(pages);
}
