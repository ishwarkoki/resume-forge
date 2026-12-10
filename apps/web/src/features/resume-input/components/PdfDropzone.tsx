import { FileText, UploadCloud, X } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/cn.ts";

export function PdfDropzone({
  fileName,
  disabled,
  onFile,
  onRemove,
}: {
  fileName: string;
  disabled?: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => {
          setOver(false);
        }}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors",
          over
            ? "border-accent-500 bg-accent-50 dark:bg-accent-600/10"
            : "border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40",
        )}
      >
        <UploadCloud className="size-8 text-slate-500 dark:text-accent-400" aria-hidden="true" />
        <p className="text-sm font-medium">Drag and drop your resume PDF here</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">or</p>
        <label
          htmlFor={inputId}
          className={cn(
            "cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100",
            disabled && "pointer-events-none opacity-50",
          )}
        >
          Choose a PDF
          <input
            id={inputId}
            ref={input}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={disabled ?? false}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {fileName && (
        <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-3 pr-1 text-sm dark:border-slate-700 dark:bg-slate-900">
          <FileText className="size-4 shrink-0 text-accent-600" aria-hidden="true" />
          <span className="truncate" data-testid="file-chip">
            {fileName}
          </span>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${fileName}`}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
