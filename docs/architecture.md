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
- **PDF output** is the browser's print-to-PDF of the HTML preview (real, selectable text; ATS safe). `.tex` export gives a typeset alternative for Overleaf.
- **Truthfulness.** Prompts forbid inventing employers, titles, dates, degrees or metrics. For skill gaps, bridge mode proposes projects the user must build before they appear on the resume.

## Data flow

resume text/PDF (pdf.js, OCR fallback) + job description -> `analyze` (Analysis) -> user answers -> `generate` (Generation) -> editable `Resume`/`CoverLetter` state -> print / `.tex` / `.json`.

## Testing

Vitest (unit + component), Playwright with a mocked provider (e2e) and axe (accessibility), Storybook for components. CI runs typecheck, ESLint (type-aware, strict), Prettier, tests with coverage, build, e2e.
