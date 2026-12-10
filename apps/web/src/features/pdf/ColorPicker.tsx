import { ACCENTS, accentHex, type AccentId } from "@resume-forge/core";
import { Check } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/cn.ts";

const OPTIONS: readonly { id: AccentId; name: string; hex: string | null }[] = [
  { id: "auto", name: "Template colour", hex: null },
  ...ACCENTS.map((a) => ({ id: a.id, name: a.name, hex: accentHex(a.id) })),
];

/** Chooses the colour of the name and section headings. Each swatch is named, never colour-only. */
export function ColorPicker({
  value,
  onChange,
}: {
  value: AccentId | undefined;
  onChange: (id: AccentId) => void;
}) {
  const current = value ?? "auto";
  return (
    <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap items-center gap-2">
      {OPTIONS.map((o) => {
        const on = o.id === current;
        return (
          <Tooltip key={o.id} content={o.name}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={o.name}
              onClick={() => {
                onChange(o.id);
              }}
              className={cn(
                "relative flex size-8 items-center justify-center rounded-full border transition-colors",
                on
                  ? "border-slate-900 dark:border-slate-50"
                  : "border-slate-300 hover:border-slate-500 dark:border-slate-700 dark:hover:border-slate-400",
              )}
            >
              <span
                aria-hidden="true"
                className="flex size-5 items-center justify-center rounded-full ring-1 ring-black/10 ring-inset"
                style={
                  o.hex
                    ? { backgroundColor: o.hex }
                    : {
                        backgroundImage:
                          "conic-gradient(#1d4ed8 0 25%, #0f766e 0 50%, #166534 0 75%, #111111 0)",
                      }
                }
              >
                {on && <Check className="size-3 text-white" strokeWidth={3} />}
              </span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
