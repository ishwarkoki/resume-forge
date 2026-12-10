import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWizard } from "@/stores/wizard.ts";
import { MAX_PDF_BYTES, useResumeImport, type ImportDeps } from "./useResumeImport.ts";

const pdf = (name = "cv.pdf", size?: number): File => {
  const f = new File(["%PDF-1.4"], name, { type: "application/pdf" });
  if (size !== undefined) Object.defineProperty(f, "size", { value: size });
  return f;
};

beforeEach(() => {
  useWizard.getState().reset();
});

describe("useResumeImport", () => {
  it("uses extracted text without OCR when there is enough", async () => {
    const deps: ImportDeps = {
      extract: vi.fn(() => Promise.resolve({ text: "word ".repeat(120), pageCount: 2 })),
      ocr: vi.fn(() => Promise.resolve("")),
    };
    const { result } = renderHook(() => useResumeImport(deps));
    await act(() => result.current.importFile(pdf()));
    expect(deps.ocr).not.toHaveBeenCalled();
    expect(useWizard.getState().usedOcr).toBe(false);
    expect(useWizard.getState().fileName).toBe("cv.pdf");
    expect(result.current.state.notice).toBeNull();
  });

  it("falls back to OCR for scanned PDFs and asks the user to proofread", async () => {
    const deps: ImportDeps = {
      extract: vi.fn(() => Promise.resolve({ text: "   ", pageCount: 1 })),
      ocr: vi.fn((_f: File, onProgress) => {
        onProgress?.("OCR page 1/1");
        return Promise.resolve("Scanned resume text that is long enough to count.");
      }),
    };
    const { result } = renderHook(() => useResumeImport(deps));
    await act(() => result.current.importFile(pdf("scan.pdf")));
    expect(deps.ocr).toHaveBeenCalledOnce();
    expect(useWizard.getState().usedOcr).toBe(true);
    expect(useWizard.getState().resumeText).toMatch(/Scanned resume/);
    expect(result.current.state.notice).toMatch(/proofread/i);
  });

  it("rejects non-PDF and oversized files with a friendly error", async () => {
    const deps: ImportDeps = { extract: vi.fn(), ocr: vi.fn() };
    const { result } = renderHook(() => useResumeImport(deps));
    await act(() => result.current.importFile(new File(["x"], "cv.docx", { type: "text/plain" })));
    expect(result.current.state.error).toMatch(/not a PDF/i);
    await act(() => result.current.importFile(pdf("big.pdf", MAX_PDF_BYTES + 1)));
    expect(result.current.state.error).toMatch(/15 MB/);
    expect(deps.extract).not.toHaveBeenCalled();
  });

  it("surfaces extraction failures", async () => {
    const deps: ImportDeps = {
      extract: vi.fn(() => Promise.reject(new Error("bad xref"))),
      ocr: vi.fn(),
    };
    const { result } = renderHook(() => useResumeImport(deps));
    await act(() => result.current.importFile(pdf()));
    expect(result.current.state.error).toMatch(/bad xref/);
  });
});
