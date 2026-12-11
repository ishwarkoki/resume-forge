import type { Resume } from "../schema/resume.ts";

const filled = (s: string): boolean => s.trim() !== "";
const join = (parts: readonly string[], sep: string): string =>
  parts
    .map((p) => p.trim())
    .filter(filled)
    .join(sep);

/** The resume as plain text (name, contact line, headings, entries, "- " bullets). */
export function resumeToPlainText(r: Resume): string {
  const out: string[] = [];
  const block = (heading: string, lines: string[]): void => {
    const kept = lines.filter(filled);
    if (kept.length > 0) out.push("", heading, ...kept);
  };
  const b = r.basics;
  if (filled(b.name)) out.push(b.name.trim());
  const contact = join([b.email, b.phone, b.location, ...b.links.map((l) => l.url)], " | ");
  if (contact) out.push(contact);
  if (filled(r.summary)) block("SUMMARY", [r.summary.trim()]);
  block(
    "SKILLS",
    r.skills
      .filter((s) => s.items.some(filled))
      .map((s) => {
        const items = s.items.filter(filled).join(", ");
        return filled(s.category) ? `${s.category.trim()}: ${items}` : items;
      }),
  );
  block(
    "EXPERIENCE",
    r.experience.flatMap((e) => [
      join([e.role, e.company, e.location, e.dates], " | "),
      ...e.bullets.filter(filled).map((x) => `- ${x.trim()}`),
    ]),
  );
  block(
    "PROJECTS",
    r.projects.flatMap((p) => [
      join([p.name, p.tech, p.dates, p.link], " | "),
      ...p.bullets.filter(filled).map((x) => `- ${x.trim()}`),
    ]),
  );
  block(
    "EDUCATION",
    r.education.map((e) => join([e.school, e.degree, e.location, e.dates, e.details], " | ")),
  );
  block(
    "CERTIFICATIONS",
    r.certifications.filter(filled).map((c) => `- ${c.trim()}`),
  );
  return out
    .filter((l, i) => l !== "" || i > 0)
    .join("\n")
    .trim();
}
