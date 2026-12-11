# Architecture

```
apps/web         React 19 + Vite + Tailwind SPA. Static assets on Cloudflare Workers. No backend.
packages/core    Framework-free TypeScript: Zod schemas, LLM clients, prompts, LaTeX export, ATS scoring.
packages/cli     Node CLI: application.json -> .tex/.pdf (tectonic/latexmk) + ATS report.
.claude/         Agent skills and subagents (jd-analyst, resume-writer, gap-planner) for terminal workflows.
```

## Decisions

- **No server.** LaTeX cannot run inside a Worker (CPU and memory limits), and a proxy would handle users' API keys. The browser calls the chosen provider directly; the Worker only serves files, so RAM and CPU are effectively zero.
- **Zod at every boundary.** LLM output, persisted state and uploaded JSON are parsed with schemas in `core`; types are inferred (`z.infer`), never hand-duplicated. Schemas are lenient (defaults) because models omit fields, and `completeJson` retries once with the validation error.
- **`core` stays framework-free** so the web app, CLI and tests share one tested implementation.
- **PDF output** is generated directly with `@react-pdf/renderer` (real, selectable text, built-in fonts, no watermark and no browser print dialog). The editor previews that same PDF with pdf.js, so what you see is what you download. `.tex` export gives a typeset alternative for Overleaf.
- **Layout is data.** Template, accent colour, section order, hidden sections and fit-to-one-page live in a Zod `Layout` schema in `core`, and every export reads it.
- **Truthfulness.** Prompts forbid inventing employers, titles, dates, degrees or metrics. For skill gaps, bridge mode proposes projects the user must build before they appear on the resume.

- **Build from notes is a second track in the same wizard.** With no resume to tailor, the user pastes notes (Notes, Sections, AI key, Review, Editor). Extraction and polish are model calls, but every fact is checked in `core/build` against the notes and the user's own answers; a rejected line falls back to the user's wording. The steps live in one lazy chunk (`features/build`), so the entry bundle barely grows.

## Data flow

resume text/PDF (pdf.js, OCR fallback) + job description -> `analyze` (Analysis; keyword gaps are recomputed deterministically by the matcher in `core/keywords`) -> interview (one grouped question per uncovered keyword, or mark it an honest gap) -> `generate` (Generation) -> editable `Resume`/`CoverLetter` state -> PDF / `.tex` / `.json`.

In the editor, three AI helpers all go through the same guarded path (Zod-parsed output, then a fact-preservation check, then a diff the user accepts or rejects):

- **Tighten** (`core/tighten`) rewords for brevity to help a resume fit on one page.
- **Rewrite** (`core/rewrite`): click text in the PDF preview to jump to its field, or double-click to rewrite that line for the job.
- **Keyword drafts** (`core/keywords`): each missing ATS keyword can be fixed with the user's own input, or an AI draft built only from evidence already in the resume. With no evidence, nothing is invented; the user can attest to real experience or mark the keyword as a gap.

Build track (no resume yet): notes (+ optional job posting) -> `extractNotesPrompt` -> `finishExtraction` (deterministic verify: unsupported employers, dates, skills and contact details are blanked and flagged; gaps become questions) -> Review (the user fixes, restores or leaves out) -> `polishPrompt` -> `finishPolish` (per-line truth checks, fallback to the user's words) -> the same editor. Without a job posting there is no cover letter, and a bridge hands the resume to the tailor track. "Write it myself" skips the model entirely.

## Testing

Vitest (unit + component), Playwright with a mocked provider (e2e) and axe (accessibility). CI (see [ci-cd.md](ci-cd.md)) runs oxlint, ESLint (type-aware, strict), typecheck, Prettier, knip, madge, tests with coverage thresholds, build with a bundle budget, e2e, audit and secret scanning, behind a single `ci-gate` check. For a guided tour of the code see [codebase-tour.md](codebase-tour.md).
