import {
  matchContact,
  matchSelection,
  SIDE_SECTIONS,
  sectionFromHeading,
  type ContactCandidate,
  type FieldCandidate,
  type SectionId,
} from "@resume-forge/core";

/** A resolved click or selection in the preview, with where it happened (viewport pixels). */
export interface PdfPick {
  candidate: FieldCandidate;
  x: number;
  y: number;
}

/** One text run of the PDF text layer, in viewport coordinates. */
export interface TextItem {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Zero-based page the run sits on. */
  page: number;
}

export interface Line {
  text: string;
  /** Zero-based column (always 0 on one-column templates; 1 is the wide main column). */
  col: number;
  /** Indexes into the item list this line was built from. */
  items: number[];
  page: number;
  top: number;
  bottom: number;
}

const squash = (s: string): string => s.replace(/\s+/g, " ").trim();

/**
 * Where the main column of a two-column layout starts: the left edge of the leftmost heading
 * that belongs in the main column. Null when it cannot be told (nothing to split).
 */
function mainColumnLeft(items: readonly TextItem[]): number | null {
  let left: number | null = null;
  for (const it of items) {
    const section = sectionFromHeading(it.text);
    if (section && !SIDE_SECTIONS.includes(section)) left = Math.min(left ?? Infinity, it.left);
  }
  return left;
}

/**
 * Groups text runs into visual lines (same page and column, overlapping vertically). Lines come
 * out page by page, column by column, top to bottom. `columns: 2` keeps a side column from being
 * merged into the main column lines that share its baseline.
 */
export function groupLines(items: readonly TextItem[], columns: 1 | 2 = 1): Line[] {
  const split = columns === 2 ? mainColumnLeft(items) : null;
  const colOf = (it: TextItem): number => (split !== null && it.left >= split - 3 ? 1 : 0);
  const order = items
    .map((item, i) => ({ item, i }))
    .filter(({ item }) => item.text.trim() !== "")
    .sort(
      (a, b) =>
        a.item.page - b.item.page ||
        a.item.top + a.item.bottom - (b.item.top + b.item.bottom) ||
        a.item.left - b.item.left,
    );
  const groups: {
    page: number;
    col: number;
    cy: number;
    h: number;
    members: { item: TextItem; i: number }[];
  }[] = [];
  for (const entry of order) {
    const { item } = entry;
    const cy = (item.top + item.bottom) / 2;
    const h = Math.max(1, item.bottom - item.top);
    const g = groups.find(
      (x) =>
        x.page === item.page &&
        x.col === colOf(item) &&
        Math.abs(x.cy - cy) <= 0.45 * Math.min(x.h, h),
    );
    if (g) g.members.push(entry);
    else groups.push({ page: item.page, col: colOf(item), cy, h, members: [entry] });
  }
  return groups
    .sort((a, b) => a.page - b.page || a.col - b.col || a.cy - b.cy)
    .map((g) => {
      const members = [...g.members].sort((a, b) => a.item.left - b.item.left);
      let text = "";
      let prevRight: number | null = null;
      for (const { item } of members) {
        const gap = prevRight === null ? 0 : item.left - prevRight;
        if (text && gap > 0.12 * g.h && !/\s$/.test(text) && !/^\s/.test(item.text)) text += " ";
        text += item.text;
        prevRight = item.right;
      }
      return {
        text: squash(text),
        col: g.col,
        items: members.map((m) => m.i),
        page: g.page,
        top: Math.min(...members.map((m) => m.item.top)),
        bottom: Math.max(...members.map((m) => m.item.bottom)),
      };
    });
}

/** The section the line sits under: the nearest heading above it (null before the first one). */
export function sectionAbove(lines: readonly Line[], at: number): SectionId | null {
  const col = lines[at]?.col ?? 0;
  for (let i = at - 1; i >= 0; i--) {
    if (lines[i]?.col !== col) continue;
    const heading = sectionFromHeading(lines[i]?.text ?? "");
    if (heading) return heading;
  }
  return null;
}

/** A wrapped bullet continues on the next line when that line is close underneath. */
function adjacent(a: Line | undefined, b: Line | undefined): boolean {
  if (!a || !b) return false;
  if (a.page !== b.page || a.col !== b.col) return false;
  const h = Math.max(1, a.bottom - a.top);
  return b.top - a.bottom < 0.9 * h;
}

/**
 * Finds the field behind a double-click. `at` is the clicked line, `clicked` the text run under
 * the pointer. Tries the line, then the run alone, then the line joined with a wrapped neighbour.
 */
export function resolveClick(
  index: FieldCandidate[],
  lines: readonly Line[],
  at: number,
  clicked: string,
): FieldCandidate | null {
  const line = lines[at];
  if (!line) return null;
  const section = sectionAbove(lines, at) ?? undefined;
  const opts = section ? { section } : undefined;
  const prev = adjacent(lines[at - 1], line) ? lines[at - 1] : undefined;
  const next = adjacent(line, lines[at + 1]) ? lines[at + 1] : undefined;
  const tries = [
    line.text,
    squash(clicked),
    next && `${line.text} ${next.text}`,
    prev && `${prev.text} ${line.text}`,
    prev && next && `${prev.text} ${line.text} ${next.text}`,
  ];
  for (const t of tries) {
    if (!t) continue;
    const hit = matchSelection(index, t, opts);
    if (hit) return hit;
  }
  return null;
}

/** Finds the field behind a mouse selection that starts on line `at`. */
export function resolveSelection(
  index: FieldCandidate[],
  lines: readonly Line[],
  at: number,
  selected: string,
): FieldCandidate | null {
  const section = sectionAbove(lines, at) ?? undefined;
  const hit = matchSelection(index, squash(selected), section ? { section } : undefined);
  return hit ?? resolveClick(index, lines, at, selected);
}

/**
 * One run can hold several contact items ("ada@example.com | 555-0100 | London"). Picks the
 * piece under the pointer, assuming the characters are spread evenly across the run.
 */
function pieceAt(text: string, frac: number | undefined): string {
  if (frac === undefined) return "";
  const at = Math.min(text.length - 1, Math.max(0, Math.floor(frac * text.length)));
  let start = 0;
  for (const part of text.split(/[|\u2022\u00b7]/)) {
    const end = start + part.length;
    if (at <= end) return part;
    start = end + 1;
  }
  return "";
}

/** Where a click on the preview should take the editor. */
export type PreviewTarget =
  | { kind: "section"; section: SectionId; via: "heading" | "nearest" }
  | { kind: "contact"; fieldId: string | null }
  | { kind: "field"; candidate: FieldCandidate };

/** Everything needed to turn a click into a target. */
export interface TargetContext {
  fields: FieldCandidate[];
  contacts: ContactCandidate[];
}

/**
 * Decides where a click on line `at` leads, most specific first: a section heading goes to its
 * card; header text (above the first heading of its column) goes to the matching contact field,
 * or the Contact card; body text goes to its field, or failing that the section it sits in.
 * Null only when the text sits outside every section and is not part of the header.
 */
export function resolveTarget(
  ctx: TargetContext,
  lines: readonly Line[],
  at: number,
  clicked: string,
  /** How far across the clicked run the pointer was (0 = left edge, 1 = right edge). */
  frac?: number,
): PreviewTarget | null {
  const line = lines[at];
  if (!line) return null;
  const heading = sectionFromHeading(line.text);
  if (heading) return { kind: "section", section: heading, via: "heading" };

  const section = sectionAbove(lines, at);
  if (!section) {
    if (line.page !== 0) return null;
    // The header: try the clicked piece, then each piece of the line, then the whole line.
    const pieces = [clicked, pieceAt(clicked, frac), line.text];
    for (const t of pieces) {
      const fieldId = matchContact(ctx.contacts, t);
      if (fieldId) return { kind: "contact", fieldId };
    }
    return { kind: "contact", fieldId: null };
  }

  const hit = resolveClick(ctx.fields, lines, at, clicked);
  if (hit) return { kind: "field", candidate: hit };
  return { kind: "section", section, via: "nearest" };
}
