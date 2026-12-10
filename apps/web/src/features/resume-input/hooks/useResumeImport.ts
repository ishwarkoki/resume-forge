import { useCallback, useState } from "react";
import {
  extractPdfText,
  needsOcr,
  type PdfExtraction,
  type ProgressFn,
} from "@/lib/pdf-extract.ts";
import { useWizard } from "@/stores/wizard.ts";

export interface ImportDeps {
  extract: (file: File, onProgress?: ProgressFn) => Promise<PdfExtraction>;
  ocr: (file: File, onProgress?: ProgressFn) => Promise<string>;
}

const defaultDeps: ImportDeps = {
  extract: extractPdfText,
  ocr: async (file, onProgress) => {
    const m = await import("@/lib/ocr.ts");
    return m.ocrPdf(file, onProgress);
  },
};

export const MAX_PDF_BYTES = 15 * 1024 * 1024;

export interface ImportState {
  busy: boolean;
  message: string;
  error: string | null;
  notice: string | null;
}

export function useResumeImport(deps: ImportDeps = defaultDeps) {
  const setResumeSource = useWizard((s) => s.setResumeSource);
  const [state, setState] = useState<ImportState>({
    busy: false,
    message: "",
    error: null,
    notice: null,
  });

  const importFile = useCallback(
    async (file: File): Promise<void> => {
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        setState({
          busy: false,
          message: "",
          error: "That is not a PDF. Upload a .pdf or paste your text below.",
          notice: null,
        });
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        setState({
          busy: false,
          message: "",
          error: "That PDF is over 15 MB. Try a smaller export or paste your text.",
          notice: null,
        });
        return;
      }
      const progress: ProgressFn = (message) => {
        setState((s) => ({ ...s, message }));
      };
      setState({ busy: true, message: "Reading PDF", error: null, notice: null });
      try {
        const { text, pageCount } = await deps.extract(file, progress);
        if (!needsOcr(text)) {
          setResumeSource(text, file.name, false);
          setState({
            busy: false,
            message: `Read ${pageCount} page${pageCount === 1 ? "" : "s"}`,
            error: null,
            notice: null,
          });
          return;
        }
        progress("No selectable text found. Starting OCR");
        const ocrText = await deps.ocr(file, progress);
        if (ocrText.trim().length < 30) {
          setState({
            busy: false,
            message: "",
            error:
              "We could not read any text from that PDF. Please paste your resume text instead.",
            notice: null,
          });
          return;
        }
        setResumeSource(ocrText, file.name, true);
        setState({
          busy: false,
          message: "OCR finished",
          error: null,
          notice:
            "This PDF was scanned, so we used OCR (first 4 pages only). Please proofread the text below for misread characters.",
        });
      } catch (e) {
        setState({
          busy: false,
          message: "",
          error:
            e instanceof Error
              ? `Could not read that PDF (${e.message}). Paste your text instead.`
              : "Could not read that PDF.",
          notice: null,
        });
      }
    },
    [deps, setResumeSource],
  );

  const dismissNotice = useCallback(() => {
    setState((s) => ({ ...s, notice: null }));
  }, []);

  return { state, importFile, dismissNotice };
}
