import { ArrowRight, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "react-router";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";
import { StatusLine } from "@/components/ui/status-line.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { MIN_RESUME_CHARS } from "@/stores/gating.ts";
import { useWizard } from "@/stores/wizard.ts";
import { useResumeImport, type ImportDeps } from "../hooks/useResumeImport.ts";
import { PdfDropzone } from "./PdfDropzone.tsx";

export function ResumeStep({ deps }: { deps?: ImportDeps }) {
  const resumeText = useWizard((s) => s.resumeText);
  const fileName = useWizard((s) => s.fileName);
  const setResumeText = useWizard((s) => s.setResumeText);
  const clearResumeFile = useWizard((s) => s.clearResumeFile);
  const { state, importFile, dismissNotice } = useResumeImport(...(deps ? [deps] : []));
  const chars = resumeText.trim().length;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Tailor your resume to any job, honestly.
        </h1>
        <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
          Start with the resume you already have. We reword and reorder what is true, and flag what
          is missing, so you never claim something you cannot back up.
        </p>
        <Link
          to="/build"
          className="-mb-2 mt-1 inline-flex items-center gap-1.5 py-2 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition-colors hover:decoration-accent-600 dark:text-slate-50 dark:decoration-slate-600"
        >
          No resume yet? Build one from your notes
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <Card className="space-y-5">
        <CardTitle>1. Your current resume</CardTitle>
        <PdfDropzone
          fileName={fileName}
          disabled={state.busy}
          onFile={(f) => {
            void importFile(f);
          }}
          onRemove={() => {
            clearResumeFile();
            setResumeText("");
          }}
        />
        <StatusLine message={state.busy ? state.message : ""} busy={state.busy} />
        {state.error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {state.error}
          </p>
        )}
        {state.notice && (
          <div
            role="note"
            className="flex items-start justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <span>{state.notice}</span>
            <button type="button" onClick={dismissNotice} className="font-medium underline">
              Got it
            </button>
          </div>
        )}
        <div>
          <Label htmlFor="resume-text">Resume text</Label>
          <Textarea
            id="resume-text"
            rows={12}
            value={resumeText}
            onChange={(e) => {
              setResumeText(e.target.value);
            }}
            placeholder="Paste your resume here, or upload a PDF above."
            aria-describedby="resume-hint"
            className="mt-1 font-mono text-[13px]"
          />
          <FieldHint id="resume-hint">
            {chars < MIN_RESUME_CHARS
              ? `Add at least ${MIN_RESUME_CHARS} characters to continue.`
              : `${chars.toLocaleString()} characters. Edit freely: this is exactly what the AI will read.`}
          </FieldHint>
        </div>
        <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
          PDF text is extracted in your browser. Nothing is uploaded to us.
        </p>
      </Card>
    </div>
  );
}
