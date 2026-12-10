export interface Segment {
  text: string;
  changed: boolean;
}

const key = (w: string): string => w.toLowerCase().replace(/^[^\w$#.+]+|[^\w%+#]+$/g, "");

function mark(words: readonly string[], other: readonly string[]): Segment[] {
  const pool = new Map<string, number>();
  for (const w of other) pool.set(key(w), (pool.get(key(w)) ?? 0) + 1);
  return words.map((w) => {
    const left = pool.get(key(w)) ?? 0;
    if (left > 0) {
      pool.set(key(w), left - 1);
      return { text: w, changed: false };
    }
    return { text: w, changed: true };
  });
}

/** Word-level comparison: words only in `before` are removed, words only in `after` are new. */
export function diffWords(before: string, after: string): { before: Segment[]; after: Segment[] } {
  const b = before.split(/\s+/).filter(Boolean);
  const a = after.split(/\s+/).filter(Boolean);
  return { before: mark(b, a), after: mark(a, b) };
}

/** Rough resume line width at 10pt body text. */
const CHARS_PER_LINE = 95;

export function describeSavings(chars: number): string {
  if (chars <= 0) return "No space saved yet";
  const lines = Math.round(chars / CHARS_PER_LINE);
  return `Saves about ${chars} characters (${lines >= 1 ? `~${lines} line${lines === 1 ? "" : "s"}` : "less than a line"})`;
}
