import {
  DEFAULT_LAYOUT,
  pruneBlankEntries,
  visibleSections,
  type Layout,
  type SectionId,
} from "../schema/layout.ts";
import { normalizeCoverLetter } from "../cover/normalize.ts";
import type { CoverLetter, Resume } from "../schema/resume.ts";

const ESC: Readonly<Record<string, string>> = {
  "&": "\\&",
  "%": "\\%",
  $: "\\$",
  "#": "\\#",
  _: "\\_",
  "{": "\\{",
  "}": "\\}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
  "\\": "\\textbackslash{}",
  // OT1 fonts draw these as inverted punctuation / dashes, so use the text-mode commands.
  "<": "\\textless{}",
  ">": "\\textgreater{}",
  "|": "\\textbar{}",
};

/** For the first argument of \\href: only these need a backslash. */
export const escapeUrl = (s: string): string => s.replace(/[%#\\{}]/g, (c) => `\\${c}`);

export const escapeTex = (s: string): string => Array.from(s, (c) => ESC[c] ?? c).join("");

const PREAMBLE = (margin: string): string => `\\documentclass[10pt,letterpaper]{article}
\\usepackage[${margin}]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem,titlesec}
\\pagestyle{empty}\\setlength{\\parindent}{0pt}
\\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt,parsep=0pt}
\\titleformat{\\section}{\\large\\bfseries\\scshape}{}{0em}{}[\\vspace{-5pt}\\hrule]
\\titlespacing*{\\section}{0pt}{7pt}{4pt}
`;

const itemize = (items: readonly string[]): string =>
  `\\begin{itemize}\n${items
    .filter(Boolean)
    .map((x) => `\\item ${escapeTex(x)}\n`)
    .join("")}\\end{itemize}\n`;

const row = (l: string, r: string, l2 = "", r2 = ""): string =>
  `\\textbf{${escapeTex(l)}}\\hfill ${escapeTex(r)}\\\\\n` +
  (l2 || r2 ? `\\textit{${escapeTex(l2)}}\\hfill \\textit{${escapeTex(r2)}}\\\\\n` : "");

function header(b: Resume["basics"]): string {
  const parts = [
    b.email && `\\href{mailto:${escapeUrl(b.email)}}{${escapeTex(b.email)}}`,
    escapeTex(b.phone),
    escapeTex(b.location),
    ...b.links
      .filter((l) => l.url.trim() || l.label.trim())
      .map((l) =>
        l.url.trim()
          ? `\\href{${escapeUrl(l.url.trim())}}{${escapeTex(l.label.trim() || l.url.trim())}}`
          : escapeTex(l.label.trim()),
      ),
  ].filter(Boolean);
  return `\\begin{center}{\\LARGE\\bfseries ${escapeTex(b.name)}}\\\\[3pt]\n${parts.join(" $|$ ")}\n\\end{center}\\vspace{-6pt}\n`;
}

function sectionTex(r: Resume, id: SectionId): string {
  switch (id) {
    case "summary":
      return `\\section{Summary}\n${escapeTex(r.summary)}\n`;
    case "skills":
      return `\\section{Technical Skills}\n${r.skills
        .map((s) => `\\textbf{${escapeTex(s.category)}:} ${escapeTex(s.items.join(", "))}\\\\\n`)
        .join("")}`;
    case "experience":
      return `\\section{Experience}\n${r.experience
        .map((x) => row(x.role, x.dates, x.company, x.location) + itemize(x.bullets))
        .join("")}`;
    case "projects":
      return `\\section{Projects}\n${r.projects
        .map(
          (p) =>
            `\\textbf{${escapeTex(p.name)}}${p.tech ? ` $|$ \\textit{${escapeTex(p.tech)}}` : ""}\\hfill ${escapeTex(p.dates)}\n${itemize(p.bullets)}`,
        )
        .join("")}`;
    case "education":
      return `\\section{Education}\n${r.education
        .map(
          (x) =>
            row(x.school, x.dates, x.degree, x.location) +
            (x.details ? `${escapeTex(x.details)}\\\\\n` : ""),
        )
        .join("")}`;
    case "certifications":
      return `\\section{Certifications}\n${itemize(r.certifications)}`;
  }
}

/** LaTeX export (classic style). Honors the user's section order and hidden sections. */
export function resumeToTex(input: Resume, layout: Layout = DEFAULT_LAYOUT): string {
  const r = pruneBlankEntries(input);
  const body = visibleSections(r, layout)
    .map((id) => sectionTex(r, id))
    .join("");
  return `${PREAMBLE("margin=0.55in,top=0.45in,bottom=0.45in")}\\begin{document}\n${header(r.basics)}${body}\\end{document}\n`;
}

export function coverLetterToTex(r: Resume, letter: CoverLetter): string {
  const c = normalizeCoverLetter(letter, r.basics.name);
  const addr = [c.recipient.name, c.recipient.title, c.recipient.company]
    .filter(Boolean)
    .map(escapeTex)
    .join("\\\\\n");
  return (
    `${PREAMBLE("margin=1in")}\\begin{document}\\setlength{\\parskip}{8pt}\n${header(r.basics)}` +
    `\\vspace{6pt}\n${escapeTex(c.date)}\\\\[4pt]\n${addr}\n\n${escapeTex(c.salutation)}\n\n` +
    c.paragraphs.map((p) => `${escapeTex(p)}\n\n`).join("") +
    `${escapeTex(c.closing)}\\\\[2pt]\n${escapeTex(r.basics.name)}\n\\end{document}\n`
  );
}
