import { ResumeSchema, type Link, type Resume } from "../schema/resume.ts";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE = /(?<![\w.])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/;
const URL_RE =
  /(?:https?:\/\/|www\.)[^\s<>()[\]"',;]+|\b(?:linkedin\.com\/(?:in|company)\/|github\.com\/|gitlab\.com\/)[A-Za-z0-9._\-/]+/gi;

function labelFor(url: string): string {
  const host = url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0]
    ?.toLowerCase();
  if (host === "linkedin.com") return "LinkedIn";
  if (host === "github.com") return "GitHub";
  if (host === "gitlab.com") return "GitLab";
  return host ?? "Website";
}

/** Contact details found literally in the notes. Nothing is guessed or completed. */
export function findContact(notes: string): { email: string; phone: string; links: Link[] } {
  const email = EMAIL.exec(notes)?.[0] ?? "";
  const withoutEmails = notes.replace(new RegExp(EMAIL.source, "g"), " ");
  const phone = PHONE.exec(withoutEmails)?.[0].trim() ?? "";
  const links: Link[] = [];
  const seen = new Set<string>();
  for (const m of withoutEmails.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:!?]+$/, "");
    const key = url
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    links.push({ label: labelFor(url), url });
  }
  return { email, phone, links };
}

/** A blank resume that holds only the contact details literally present in the notes. */
export function manualResume(notes: string): Resume {
  return ResumeSchema.parse({ basics: findContact(notes) });
}
