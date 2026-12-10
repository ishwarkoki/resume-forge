import { cn } from "@/lib/cn.ts";
import type { Segment } from "./diff.ts";

/** Renders one side of a word diff: removed words struck through, added words highlighted. */
export function Words({ segments, tone }: { segments: Segment[]; tone: "removed" | "added" }) {
  return (
    <>
      {segments.map((s, i) => (
        <span
          key={`${i}-${s.text}`}
          className={cn(
            s.changed &&
              (tone === "removed"
                ? "rounded-sm bg-red-500/10 text-slate-500 line-through decoration-red-500/50 dark:text-slate-400"
                : "rounded-sm bg-accent-600/25"),
          )}
        >
          {s.text}{" "}
        </span>
      ))}
    </>
  );
}
