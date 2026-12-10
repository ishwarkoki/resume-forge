import type { CoverLetter } from "../schema/resume.ts";

const CLOSING_LINE =
  /^(sincerely|best regards|kind regards|warm regards|warmest regards|regards|best wishes|best|yours (?:sincerely|faithfully|truly)|respectfully(?: yours)?|thank you|thanks|many thanks|cheers|with appreciation|with gratitude)\s*[,.!]*$/i;
const SALUTATION_LINE = /^dear\b[^.!?]*,$/i;

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j] ?? 0;
      prev[j] = Math.min(up + 1, (prev[j - 1] ?? 0) + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length] ?? 0;
}

const tokens = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[\s,]+/)
    .map((w) => w.replace(/[^\p{L}'-]/gu, ""))
    .filter(Boolean);

/** Does this line look like the candidate's name, even if the model spelled it a bit differently? */
function isNameLike(line: string, name: string): boolean {
  const text = line.trim().replace(/[,]+$/, "");
  if (!text || text.length > 48 || /[!?:;@\d]/.test(text)) return false;
  const words = tokens(text);
  if (words.length === 0 || words.length > 5) return false;
  const nameTokens = tokens(name);
  const close = words.some((w) =>
    nameTokens.some((n) => w === n || (n.length >= 4 && w.length >= 4 && distance(w, n) <= 2)),
  );
  if (close) return true;
  // Unknown spelling: accept a short, plain run of capitalised words with no sentence punctuation.
  return !/[.]$/.test(text) && text.split(/\s+/).every((w) => /^\p{Lu}[\p{L}'’.-]*$/u.test(w));
}

const isSignOffLine = (line: string, name: string): boolean =>
  CLOSING_LINE.test(line.trim()) || isNameLike(line, name);

/** "Sincerely, Jane Doe" on one line. */
function splitInlineSignOff(line: string, name: string): { closing: string } | null {
  const m = /^([^,]{3,24}),\s*(.+)$/.exec(line.trim());
  if (!m) return null;
  const head = `${m[1] ?? ""},`;
  return CLOSING_LINE.test(head) && isNameLike(m[2] ?? "", name) ? { closing: head } : null;
}

/**
 * Makes a generated cover letter safe to lay out. Models often write the sign-off into the body,
 * or put the name in `closing`, and the layout then adds its own: "Sincerely, Jane / Jane Doe" and
 * the name again. This removes any salutation, closing or name left in the paragraphs and keeps a
 * single closing phrase, so the layout can add exactly one closing and one signature.
 */
export function normalizeCoverLetter(letter: CoverLetter, name: string): CoverLetter {
  const blocks = letter.paragraphs.map((p) =>
    p
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l, i, all) => l !== "" || i < all.length),
  );

  // A repeated salutation at the top.
  const firstBlock = blocks[0];
  if (firstBlock?.[0] !== undefined) {
    const first = firstBlock[0];
    if (
      first.toLowerCase() === letter.salutation.trim().toLowerCase() ||
      SALUTATION_LINE.test(first)
    ) {
      firstBlock.shift();
    }
  }

  // Sign-off lines at the end of the body, however many times the model wrote them.
  let found = "";
  for (;;) {
    const last = blocks[blocks.length - 1];
    if (!last) break;
    while (last.length > 0 && (last[last.length - 1] ?? "") === "") last.pop();
    const line = last[last.length - 1];
    if (line === undefined) {
      blocks.pop();
      continue;
    }
    const inline = splitInlineSignOff(line, name);
    if (inline) {
      found ||= inline.closing;
      last.pop();
    } else if (isSignOffLine(line, name)) {
      if (CLOSING_LINE.test(line)) found ||= line;
      last.pop();
    } else {
      break;
    }
  }

  const paragraphs = blocks.map((b) => b.filter(Boolean).join(" ").trim()).filter(Boolean);

  // `closing` is only the phrase, never the name.
  const closingLines = letter.closing
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const phrase =
    closingLines.find((l) => CLOSING_LINE.test(l)) ??
    closingLines.map((l) => splitInlineSignOff(l, name)?.closing).find(Boolean) ??
    found;
  const closing = (phrase || "Sincerely,").replace(/[.!\s]+$/, "").replace(/,?$/, ",");

  return { ...letter, paragraphs, closing };
}
