import { getField, unresolvedMissing, type BuildExtraction } from "@resume-forge/core";

export interface ReviewState {
  answers: Readonly<Record<string, string>>;
  blanks: readonly string[];
  removed: readonly string[];
  dismissed: readonly string[];
}

/** The entry a flag or question path belongs to ("experience.0.bullets.1" -> "experience.0"). */
export function entryOf(path: string): string {
  const [head = "", index = ""] = path.split(".");
  if (head === "experience" || head === "projects" || head === "education") {
    return `${head}.${index}`;
  }
  if (head === "skills" || head === "certifications" || head === "summary") return head;
  return "basics";
}

function bulletCount(ex: BuildExtraction, entry: string): number {
  const [head = "", index = ""] = entry.split(".");
  const n = Number(index);
  if (!Number.isInteger(n)) return 0;
  if (head === "experience") {
    return (ex.profile.experience[n]?.bullets ?? []).filter((b) => b.trim()).length;
  }
  if (head === "projects") {
    return (ex.profile.projects[n]?.bullets ?? []).filter((b) => b.trim()).length;
  }
  return 0;
}

/**
 * How many things still need the user's eye: flags nobody has dealt with, empty facts we ask for,
 * and entries without any line that have no answer either. Entries left out never count.
 */
export function checkCount(ex: BuildExtraction, state: ReviewState): number {
  const removed = new Set(state.removed);
  const dismissed = new Set(state.dismissed);
  const flags = ex.flags.filter(
    (f) => !dismissed.has(f.id) && !removed.has(entryOf(f.path)),
  ).length;
  const missing = unresolvedMissing(ex, [...state.blanks], [...state.removed]).filter(
    (q) => !getField(ex.profile, q.path)?.trim(),
  ).length;
  const bare = ex.questions.filter(
    (q) =>
      q.kind === "no_bullets" &&
      !removed.has(q.path) &&
      bulletCount(ex, q.path) === 0 &&
      !(state.answers[q.id] ?? "").trim(),
  ).length;
  return flags + missing + bare;
}
