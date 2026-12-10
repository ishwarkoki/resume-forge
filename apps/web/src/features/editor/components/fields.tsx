import type { Resume } from "@resume-forge/core";
import { useState, type ReactNode } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";

export type LinesName =
  "certifications" | `experience.${number}.bullets` | `projects.${number}.bullets`;
export type CsvName = `skills.${number}.items`;

const toId = (name: string): string => `f-${name.replaceAll(".", "-")}`;

/** One item per line. */
export function LinesField({
  name,
  label,
  rows = 4,
  hint,
}: {
  name: LinesName;
  label: string;
  rows?: number;
  hint?: ReactNode;
}) {
  const { control } = useFormContext<Resume>();
  const id = toId(name);
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Textarea
            id={id}
            rows={rows}
            className="mt-1"
            value={field.value.join("\n")}
            onChange={(e) => {
              field.onChange(e.target.value.split("\n"));
            }}
            onBlur={field.onBlur}
          />
        )}
      />
      {hint && <FieldHint>{hint}</FieldHint>}
    </div>
  );
}

const parseCsv = (text: string): string[] =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Comma-separated list that keeps the raw text while typing. */
export function CsvField({ name, label }: { name: CsvName; label: string }) {
  const { control } = useFormContext<Resume>();
  const id = toId(name);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <CsvInput
          id={id}
          label={label}
          value={field.value}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}

function CsvInput({
  id,
  label,
  value,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  onBlur: () => void;
}) {
  const [text, setText] = useState(value.join(", "));
  // Follow outside changes (e.g. a reorder or reload) without clobbering what the user is typing:
  // adjust state during render, keyed on content so a fresh array with the same items is a no-op.
  const incoming = value.join("|");
  const [seen, setSeen] = useState(incoming);
  if (incoming !== seen) {
    setSeen(incoming);
    if (parseCsv(text).join("|") !== incoming) setText(value.join(", "));
  }
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={2}
        className="mt-1 min-h-16"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseCsv(e.target.value));
        }}
        onBlur={onBlur}
      />
    </div>
  );
}
