import type { CoverLetter, Layout, Resume } from "@resume-forge/core";
import { Braces, FileCode2, FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { downloadJson, downloadPdf, downloadTex, type DocKind } from "../export.ts";

export function ExportBar({
  kind,
  resume,
  letter,
  layout,
}: {
  kind: DocKind;
  resume: Resume;
  letter: CoverLetter;
  layout: Layout;
}) {
  const label = kind === "resume" ? "resume" : "cover letter";
  const [busy, setBusy] = useState(false);
  const savePdf = (): void => {
    setBusy(true);
    downloadPdf(kind, resume, letter, layout)
      .then(() => {
        toast.success(`Saved your ${label} as a PDF.`);
      })
      .catch((e: unknown) => {
        toast.error(friendlyError(e));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Export">
      <Button onClick={savePdf} disabled={busy}>
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <FileDown className="size-4" aria-hidden="true" />
        )}
        Download PDF
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          downloadTex(kind, resume, letter, layout);
        }}
        aria-label={`Download ${label} as .tex`}
        title="LaTeX source in the Classic style"
      >
        <FileCode2 className="size-4" aria-hidden="true" />
        .tex
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          downloadJson(resume, letter, layout);
        }}
        aria-label="Download data as .json"
      >
        <Braces className="size-4" aria-hidden="true" />
        .json
      </Button>
    </div>
  );
}
