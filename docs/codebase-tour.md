# Codebase tour

How Resume Forge works end to end, where things live, and how to find your way around. For the short version of the architecture see [architecture.md](architecture.md); for setup and rules see [CONTRIBUTING.md](../CONTRIBUTING.md). This page is also available as a [single-file HTML version](codebase-tour.html) with a diagram.

- [The idea in one minute](#the-idea-in-one-minute)
- [Data flow](#data-flow)
- [Monorepo map](#monorepo-map)
- [Guided reading order](#guided-reading-order)
- [Where do I look when...](#where-do-i-look-when)
- [Key design decisions and gotchas](#key-design-decisions-and-gotchas)
- [Glossary](#glossary)
- [Your first contribution, traced](#your-first-contribution-traced)

## The idea in one minute

A user pastes (or uploads) a resume and a job description and supplies their own AI key. The app asks the model to analyse the gap, interviews the user about what they really did, then generates a tailored resume and cover letter. The user edits both in a form next to a live PDF preview and downloads a PDF (or `.tex`, or `.json`). The app is live at [https://resumeforge.ishwarkokkili.com](https://resumeforge.ishwarkokkili.com). There is **no backend**: the browser calls the AI provider directly, and all drafts stay in `localStorage`. Because the product is about honest job applications, the code also contains guards that stop a model from inventing facts.

## Data flow

```
 ┌────────────┐   ┌────────────┐   ┌──────────────┐   ┌─────────────┐   ┌─────────────┐
 │ 1 Resume   │ → │ 2 Job      │ → │ 3 AI key     │ → │ 4 Interview │ → │ 5 Editor    │
 │ text / PDF │   │ description│   │ + provider   │   │ answers,    │   │ form + live │
 │ (pdf.js,   │   │            │   │ (Analyze)    │   │ freedom     │   │ PDF preview │
 │  OCR)      │   │            │   │              │   │ (Generate)  │   │ + export    │
 └─────┬──────┘   └─────┬──────┘   └──────┬───────┘   └──────┬──────┘   └──────┬──────┘
       │                │                 │                  │                 │
       ▼                ▼                 ▼                  ▼                 ▼
   ┌───────────────────────────────────────────────────────────────────────────────┐
   │ Zustand stores (apps/web/src/stores): wizard (persisted, Zod-parsed),          │
   │ settings (provider, model, key handling), focus (preview → form jumps)         │
   └───────────────────────────────────────────────────────────────────────────────┘
                                          │
                            useAnalyze / useGenerate (TanStack Query mutations)
                                          │
                                          ▼
   ┌───────────────────────────────────────────────────────────────────────────────┐
   │ packages/core                                                                  │
   │ prompts → completeJson (fetch to provider, extractJson, Zod parse, 1 retry)   │
   │ keywords (match, aliases, evidence, questions, draft guard) · ats · tex       │
   │ schema · tighten + rewrite fact checks · field index for click-to-edit        │
   └───────────────────────────────────────────────────────────────────────────────┘
                                          │ fetch (direct, CSP-allowed origins only)
                                          ▼
                    Gemini · Groq · OpenRouter · Anthropic · OpenAI
```

Step by step, with the code that does each:

1. **Resume input.** [`ResumeStep`](../apps/web/src/features/resume-input/components/ResumeStep.tsx) accepts pasted text or a PDF. [`pdf-extract.ts`](../apps/web/src/lib/pdf-extract.ts) pulls text with pdf.js; if a page has almost no text, [`ocr.ts`](../apps/web/src/lib/ocr.ts) falls back to tesseract.js (first 4 pages, lazy-loaded). Result goes to `wizard.resumeText`.
2. **Job input.** [`JobStep`](../apps/web/src/features/job-input/components/JobStep.tsx) stores `wizard.jobText`.
3. **Key and provider.** [`ProviderStep`](../apps/web/src/features/provider-settings/components/ProviderStep.tsx) edits `settings` (provider, optional custom model, key). The key is held in memory and mirrored to `sessionStorage`, or `localStorage` if the user opts in ([`storage.ts`](../apps/web/src/lib/storage.ts)). [`useAnalyze`](../apps/web/src/features/provider-settings/hooks/useLlmCalls.ts) calls `completeJson` with `ANALYZE_SYSTEM` and `AnalysisSchema`, then runs the result through core's **`finalizeAnalysis`** ([`keywords/questions.ts`](../packages/core/src/keywords/questions.ts)): the model's parse of the resume is kept, but the must-have `gaps` are recomputed with our own matcher, and the interview is rebuilt as one question per uncovered keyword (`buildInterview`: related keywords grouped, at most 8, plus up to 2 of the model's own non-keyword questions). Setting a new analysis clears old answers and skipped keywords.
4. **Interview.** [`InterviewStep`](../apps/web/src/features/interview/components/InterviewStep.tsx) shows the questions with progress (`interviewProgress`), a per-keyword "I have not used this" toggle (stored as `wizard.skippedKeywords`) and the **freedom** level (strict, reframe, bridge). `useGenerate` sends the answers using [`buildGenerateUser`](../apps/web/src/features/interview/prompts.ts), which adds `keyword_answers` (the user's own words per keyword) and `skipped_keywords` (never to be mentioned), together with `generateSystem(freedom)`, validated by `GenerationSchema`. `wizard.setGeneration` stores the resume, cover letter and suggested projects and bumps `resumeRev`.
5. **Editor.** [`EditorStep`](../apps/web/src/features/editor/components/EditorStep.tsx) shows [`ResumeForm`](../apps/web/src/features/editor/components/ResumeForm.tsx) (react-hook-form) beside [`PdfPreview`](../apps/web/src/features/pdf/PdfPreview.tsx). The form writes valid values back to the wizard store on every change; the preview re-renders from the store (debounced). Side tools: the ATS panel (keyword coverage; each missing keyword is a clickable pill and **Fix all** walks through them, see below), tighten, click-to-edit rewrite, template/accent/fit/section order.
6. **Export.** [`export.ts`](../apps/web/src/features/export/export.ts) builds the PDF with the same `renderPdf` the preview uses, or `.tex` and `.json`.

The five wizard steps are gated by [`stores/gating.ts`](../apps/web/src/stores/gating.ts) (`canEnter`): you cannot reach a step until the previous ones have what they need.

### What happens inside the editor

```
form edit ──► wizard.resume ──► renderPdf(kind, resume, letter, layout)
                                   │  pruneBlankEntries → simplifyDeep (WinAnsi)
                                   │  react-pdf ResumeDocument (theme + scale)
                                   │  fit on: build, count pages, binary-search scale
                                   ▼
                            PDF blob ──► pdf.js canvas + invisible text layer
                                              │ click / double-click / selection
                                              ▼
                  groupLines → resolveTarget (pick.ts) ──► core buildFieldIndex / matchSelection
                                              │
                  ┌───────────────────────────┴──────────────┐
                  ▼                                          ▼
      focus store request: scroll + focus +        RewritePopover: useRewrite → completeJson
      flash the form field (ResumeForm)            → checkFieldRewrite → focus.bridge.applyText
```

### What happens when you fix a missing keyword

```
ATS pill / Fix all ──► KeywordDialog (features/keywords)
   evidence mode: findEvidence(...)  ──► lines that already support the keyword
   note mode:     user ticks "I have real experience" and writes what they did
        │
        ▼  draftBlockedReason(...)  (the only door to the model)
   useKeywordDraft ──► completeJson(KEYWORD_DRAFT_SYSTEM) ──► checkKeywordDraft(...)
        │ rejected: shown with a reason, nothing changes
        ▼ passes the guard
   diff shown to the user ──► Accept ──► applyKeywordDraft ──► store (+ toast with Undo)
```

The AI only ever sees evidence lines from the resume or profile, or the user's own attested note. The user can also type the bullet themselves and skip the AI entirely. See the [guard gotcha](#keyword-drafts-and-the-heuristic-guard).

### What happens when you build from notes

```
/build or the "No resume yet?" link ──► wizard.track = "build"
Notes ► Sections ► AI key ► Review ► Editor     (features/build, one lazy chunk)
   notes (+ job posting) ──► extractNotesPrompt ──► completeJson ──► finishExtraction
        verify: blank anything the notes don't support, flag it, plan questions
   Review: fix, answer, "It's true, keep it", "Leave blank", "Leave out"
   ──► polishPrompt ──► completeJson ──► finishPolish
        per-line checks; a rejected line keeps the user's own wording
   ──► wizard.loadBuiltResume ──► the same editor (no Cover letter tab without a job)
"Write it myself": manualResume(notes) ──► editor, no model call
```

Everything above the editor lives in `packages/core/src/build` and the stores in `stores/build.ts`; the step screens are lazy-loaded. "Tailor this resume to a job" in the editor calls `startTailorFrom` to continue in the tailor track.

## Monorepo map

pnpm workspace ([`pnpm-workspace.yaml`](../pnpm-workspace.yaml)); TypeScript config shared via [`tsconfig.base.json`](../tsconfig.base.json).

| Path                                            | What lives there                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`packages/core`](../packages/core/src)         | Framework-free logic. Imported as `@resume-forge/core` (source exports, no build step)   |
| [`apps/web`](../apps/web/src)                   | The React 19 + Vite + Tailwind v4 SPA                                                    |
| [`packages/cli`](../packages/cli/src/main.ts)   | Node CLI: `application.json` to `.tex` / PDF (tectonic or latexmk) plus an ATS report    |
| [`.claude/`](../.claude)                        | Agent skills (`tailor-application`, `grill-intake`) and subagents for terminal workflows |
| [`.github/`](../.github)                        | Workflows, rulesets, dependabot, templates                                               |
| [`scripts/`](../scripts/check-bundle-size.mjs)  | Bundle budget check                                                                      |
| [`examples/`](../examples/profile.example.json) | Example data                                                                             |
| `profile/`, `applications/`                     | Personal, gitignored. The terminal agent workflow reads and writes them                  |

### `packages/core/src`

| Folder                                                          | Key exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`schema/resume.ts`](../packages/core/src/schema/resume.ts)     | `ResumeSchema`, `CoverLetterSchema`, `JobSchema`, `AnalysisSchema`, `GenerationSchema`, `FreedomSchema` and inferred types. Lenient by design                                                                                                                                                                                                                                                                                                                                 |
| [`schema/layout.ts`](../packages/core/src/schema/layout.ts)     | `LayoutSchema`, `TEMPLATES`, `ACCENTS`, `SECTION_IDS`, `visibleSections`, `pruneBlankEntries`, `moveItem`. Everything about sections, order and style                                                                                                                                                                                                                                                                                                                         |
| [`llm/`](../packages/core/src/llm/client.ts)                    | `providers.ts` (provider registry), `client.ts` (`completeText`, `completeJson`), `json.ts` (`extractJson`), `errors.ts` (`LlmError` kinds)                                                                                                                                                                                                                                                                                                                                   |
| [`prompts/prompts.ts`](../packages/core/src/prompts/prompts.ts) | `ANALYZE_SYSTEM`, `generateSystem(freedom)`, `FREEDOM_RULES`                                                                                                                                                                                                                                                                                                                                                                                                                  |
| [`ats/score.ts`](../packages/core/src/ats/score.ts)             | `scoreResume` (must-have keywords weigh 3x), `cleanJobKeywords`. Matching is delegated to `keywords/match.ts`                                                                                                                                                                                                                                                                                                                                                                 |
| [`keywords/`](../packages/core/src/keywords/match.ts)           | `match.ts`: `containsKeyword`, `keywordKeys` (plural/stem folding, alias groups, filler such as "experience with" ignored). `aliases.ts`: `ALIAS_GROUPS` (true equivalents only), `KEYWORD_CATEGORIES`. `evidence.ts`: `findEvidence`, `jobContext`. `questions.ts`: `planKeywordQuestions`, `buildInterview`, `interviewProgress`, `finalizeAnalysis`. `draft.ts`: `draftBlockedReason`, `KeywordDraftSchema`, `checkKeywordDraft`, `planEvidenceDraft`, `applyKeywordDraft` |
| [`tighten/tighten.ts`](../packages/core/src/tighten/tighten.ts) | `extractFacts`, `checkRewrite`, `collectTightenTargets`, `vetTightenEdits`, `applyTightenEdits`, `tightenPrompt`                                                                                                                                                                                                                                                                                                                                                              |
| [`rewrite/`](../packages/core/src/rewrite/fields.ts)            | `fields.ts`: `buildFieldIndex`, `matchSelection`, `sectionFromHeading`, `buildContactIndex`. `rewrite.ts`: `rewriteFieldPrompt`, `checkFieldRewrite`                                                                                                                                                                                                                                                                                                                          |
| [`cover/normalize.ts`](../packages/core/src/cover/normalize.ts) | `normalizeCoverLetter`: strips sign-offs and names models repeat in the body                                                                                                                                                                                                                                                                                                                                                                                                  |
| [`build/`](../packages/core/src/build/verify.ts)                | Build from notes: `notes.ts` (extract prompt), `verify.ts` (`finishExtraction`), `gaps.ts`, `polish.ts` (`finishPolish`), `ground.ts` (truth checks), `presets.ts`, `contact.ts`, `plain.ts`                                                                                                                                                                                                                                                                                  |
| [`tex/tex.ts`](../packages/core/src/tex/tex.ts)                 | `resumeToTex`, `coverLetterToTex`, `escapeTex`                                                                                                                                                                                                                                                                                                                                                                                                                                |

### `apps/web/src`

| Folder                                                                                                                                    | What                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`app/`](../apps/web/src/app/App.tsx)                                                                                                     | Shell: providers, header, stepper, [`WizardPage`](../apps/web/src/app/routes/WizardPage.tsx), `useGate`                     |
| [`stores/`](../apps/web/src/stores/wizard.ts)                                                                                             | `wizard.ts`, `settings.ts`, `focus.ts`, `gating.ts` (Zustand)                                                               |
| `features/resume-input`, `job-input`, `provider-settings`, `interview`                                                                    | One folder per wizard step (components, hooks, prompt builders)                                                             |
| [`features/build`](../apps/web/src/features/build/BuildSteps.tsx)                                                                         | "Build from notes" steps (Notes, Sections, key, Review) and the extract and polish hooks. One lazy chunk                    |
| [`features/keywords`](../apps/web/src/features/keywords/KeywordDialog.tsx)                                                                | `KeywordDialog` (fix a missing keyword: evidence or own note, diff, accept) and `useKeywordDraft` (gate, model call, guard) |
| [`features/editor`](../apps/web/src/features/editor/components/EditorStep.tsx)                                                            | `EditorStep`, `ResumeForm`, `CoverLetterForm`, sortable sections, `AtsPanel`, `SuggestedProjects`                           |
| [`features/pdf`](../apps/web/src/features/pdf/render.ts)                                                                                  | The PDF engine: `render.ts`, `documents.tsx`, `theme.ts`, `text.ts`, `pages.ts`, `pick.ts`, `PdfPreview.tsx`, pickers       |
| [`features/tighten`](../apps/web/src/features/tighten/TightenPanel.tsx), [`rewrite`](../apps/web/src/features/rewrite/RewritePopover.tsx) | The two AI editing flows                                                                                                    |
| [`features/export`](../apps/web/src/features/export/export.ts)                                                                            | PDF, `.tex` and `.json` downloads                                                                                           |
| [`features/guide`](../apps/web/src/features/guide/components/GuidePage.tsx)                                                               | The "how to get an API key" page                                                                                            |
| [`components/ui`](../apps/web/src/components/ui/button.tsx)                                                                               | Primitives (Radix + class-variance-authority + Tailwind), with Storybook stories                                            |
| [`lib/`](../apps/web/src/lib/storage.ts)                                                                                                  | `storage`, `pdf-extract`, `ocr`, `download`, `errors`, `cn`                                                                 |
| [`styles/index.css`](../apps/web/src/styles/index.css)                                                                                    | Tailwind v4 `@theme` tokens (fonts, neutral ramp, accent)                                                                   |

Other places: [`apps/web/public/_headers`](../apps/web/public/_headers) (security headers and CSP), [`apps/web/e2e`](../apps/web/e2e/helpers.ts) (Playwright), [`apps/web/wrangler.jsonc`](../apps/web/wrangler.jsonc) (Cloudflare Workers assets, SPA fallback).

## Guided reading order

About two to three hours, in this order. Each step builds on the last.

1. [README.md](../README.md), then [CLAUDE.md](../CLAUDE.md) (project rules) and [architecture.md](architecture.md).
2. [`schema/resume.ts`](../packages/core/src/schema/resume.ts): the data model. Everything else is a function of these types.
3. [`llm/client.ts`](../packages/core/src/llm/client.ts) and its [test](../packages/core/src/llm/client.test.ts): how a provider call, JSON extraction, Zod validation and the single retry work. Then [`prompts.ts`](../packages/core/src/prompts/prompts.ts): note the freedom levels.
4. [`stores/wizard.ts`](../apps/web/src/stores/wizard.ts) and [`gating.ts`](../apps/web/src/stores/gating.ts): persisted state and step rules.
5. [`useLlmCalls.ts`](../apps/web/src/features/provider-settings/hooks/useLlmCalls.ts) and [`WizardPage.tsx`](../apps/web/src/app/routes/WizardPage.tsx): how steps connect to core.
6. [`schema/layout.ts`](../packages/core/src/schema/layout.ts): templates, accents, sections, `visibleSections`.
7. [`pdf/render.ts`](../apps/web/src/features/pdf/render.ts), then [`theme.ts`](../apps/web/src/features/pdf/theme.ts) and [`documents.tsx`](../apps/web/src/features/pdf/documents.tsx): how a `Resume` becomes a PDF, including the fit search.
8. [`EditorStep.tsx`](../apps/web/src/features/editor/components/EditorStep.tsx) and [`ResumeForm.tsx`](../apps/web/src/features/editor/components/ResumeForm.tsx): the form, the store bridge and the focus requests.
9. [`PdfPreview.tsx`](../apps/web/src/features/pdf/PdfPreview.tsx), [`pick.ts`](../apps/web/src/features/pdf/pick.ts), [`stores/focus.ts`](../apps/web/src/stores/focus.ts) and core [`rewrite/fields.ts`](../packages/core/src/rewrite/fields.ts): click-to-edit. The hardest part of the code; read the tests ([`pick.test.ts`](../apps/web/src/features/pdf/pick.test.ts)) alongside.
10. [`keywords/match.ts`](../packages/core/src/keywords/match.ts), [`questions.ts`](../packages/core/src/keywords/questions.ts) and [`draft.ts`](../packages/core/src/keywords/draft.ts): how keyword coverage, the interview and AI keyword drafts work (read their tests alongside).
11. [`tighten.ts`](../packages/core/src/tighten/tighten.ts) and [`rewrite.ts`](../packages/core/src/rewrite/rewrite.ts): how AI edits are fact-checked.
12. [`e2e/helpers.ts`](../apps/web/e2e/helpers.ts) and [`wizard.spec.ts`](../apps/web/e2e/wizard.spec.ts): the whole app, as a test.
13. [`ci.yml`](../.github/workflows/ci.yml) and [docs/ci-cd.md](ci-cd.md): what gates a merge.

## Where do I look when...

| When...                                                     | Look at                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A PDF looks wrong (spacing, fonts, overflow, colours)       | [`features/pdf/documents.tsx`](../apps/web/src/features/pdf/documents.tsx) and [`theme.ts`](../apps/web/src/features/pdf/theme.ts)                                                                                                                                                                                                            |
| Odd characters or missing glyphs in the PDF                 | [`pdf/text.ts`](../apps/web/src/features/pdf/text.ts) (`simplifyForPdf` and its replacement table)                                                                                                                                                                                                                                            |
| "Fit to one page" shrinks too much or not enough            | [`pdf/render.ts`](../apps/web/src/features/pdf/render.ts) (search), `theme.ts` (`FIT_SCALES`, `scaleTheme`, `MIN_BODY_PT`), [`pages.ts`](../apps/web/src/features/pdf/pages.ts)                                                                                                                                                               |
| Clicking the preview does not jump to the right field       | [`pdf/pick.ts`](../apps/web/src/features/pdf/pick.ts) (line grouping, `resolveTarget`), core [`rewrite/fields.ts`](../packages/core/src/rewrite/fields.ts) (`buildFieldIndex`, matching)                                                                                                                                                      |
| Jump happens but the field is not focused or flashed        | [`ResumeForm.tsx`](../apps/web/src/features/editor/components/ResumeForm.tsx) focus effect, [`stores/focus.ts`](../apps/web/src/stores/focus.ts) (`fieldElementId`)                                                                                                                                                                           |
| Accepting an AI rewrite does not change the form            | `focus.ts` `bridge.applyText`, [`useRewrite.ts`](../apps/web/src/features/rewrite/useRewrite.ts), [`RewritePopover.tsx`](../apps/web/src/features/rewrite/RewritePopover.tsx)                                                                                                                                                                 |
| A rewrite is rejected ("Added the number...")               | core [`checkFieldRewrite`](../packages/core/src/rewrite/rewrite.ts) and [`extractFacts`](../packages/core/src/tighten/tighten.ts)                                                                                                                                                                                                             |
| ATS score or keyword coverage                               | core [`ats/score.ts`](../packages/core/src/ats/score.ts); UI in [`AtsPanel.tsx`](../apps/web/src/features/editor/components/AtsPanel.tsx)                                                                                                                                                                                                     |
| ATS says 0% or a keyword will not match                     | core [`keywords/match.ts`](../packages/core/src/keywords/match.ts) (tokenising, stemming) and [`aliases.ts`](../packages/core/src/keywords/aliases.ts) (add an alias group); then `cleanJobKeywords` in `ats/score.ts`                                                                                                                        |
| Interview asks too few (or too many) questions              | core [`keywords/questions.ts`](../packages/core/src/keywords/questions.ts) (`planKeywordQuestions`, `MAX_KEYWORD_QUESTIONS`, `finalizeAnalysis`); progress UI in [`InterviewStep.tsx`](../apps/web/src/features/interview/components/InterviewStep.tsx)                                                                                       |
| AI keyword draft rejected, or the AI button is disabled     | core [`keywords/draft.ts`](../packages/core/src/keywords/draft.ts) (`checkKeywordDraft` for rejections, `draftBlockedReason` for the gate), `evidence.ts` (`findEvidence`); UI in [`KeywordDialog.tsx`](../apps/web/src/features/keywords/KeywordDialog.tsx) and [`useKeywordDraft.ts`](../apps/web/src/features/keywords/useKeywordDraft.ts) |
| Model output is wrong, missing fields, or not JSON          | [`prompts/prompts.ts`](../packages/core/src/prompts/prompts.ts), [`llm/json.ts`](../packages/core/src/llm/json.ts), `completeJson` in [`client.ts`](../packages/core/src/llm/client.ts), schemas in [`schema/resume.ts`](../packages/core/src/schema/resume.ts)                                                                               |
| A provider returns 401 / 429 / CORS errors                  | [`llm/client.ts`](../packages/core/src/llm/client.ts) (`postJson` maps status to `LlmError` kind), [`llm/errors.ts`](../packages/core/src/llm/errors.ts), [`lib/errors.ts`](../apps/web/src/lib/errors.ts)                                                                                                                                    |
| Add or change a provider, default model, or key link        | [`llm/providers.ts`](../packages/core/src/llm/providers.ts), `client.ts`, `public/_headers`, [`GuidePage.tsx`](../apps/web/src/features/guide/components/GuidePage.tsx)                                                                                                                                                                       |
| The app works in dev but a request is blocked in production | [`apps/web/public/_headers`](../apps/web/public/_headers) (CSP `connect-src`, `script-src`, `worker-src`), then [`e2e/csp.spec.ts`](../apps/web/e2e/csp.spec.ts)                                                                                                                                                                              |
| Saved draft is lost, reset, or fails to load                | [`stores/wizard.ts`](../apps/web/src/stores/wizard.ts) (`PersistedWizardSchema`, `merge`), [`lib/storage.ts`](../apps/web/src/lib/storage.ts) (`STORAGE_KEYS`)                                                                                                                                                                                |
| API key persistence / "remember" behaviour                  | [`stores/settings.ts`](../apps/web/src/stores/settings.ts), `keyStore` in `storage.ts`                                                                                                                                                                                                                                                        |
| A step is locked or unlocked unexpectedly                   | [`stores/gating.ts`](../apps/web/src/stores/gating.ts)                                                                                                                                                                                                                                                                                        |
| Form shows stale data after an AI edit or "Clear data"      | `resumeRev` / `epoch` keys: [`EditorStep.tsx`](../apps/web/src/features/editor/components/EditorStep.tsx), [`WizardPage.tsx`](../apps/web/src/app/routes/WizardPage.tsx)                                                                                                                                                                      |
| PDF upload, text extraction or OCR                          | [`lib/pdf-extract.ts`](../apps/web/src/lib/pdf-extract.ts), [`lib/ocr.ts`](../apps/web/src/lib/ocr.ts), [`useResumeImport.ts`](../apps/web/src/features/resume-input/hooks/useResumeImport.ts)                                                                                                                                                |
| `.tex` export or the CLI                                    | core [`tex/tex.ts`](../packages/core/src/tex/tex.ts), [`packages/cli/src/main.ts`](../packages/cli/src/main.ts)                                                                                                                                                                                                                               |
| Colours, fonts, dark mode in the app UI                     | [`styles/index.css`](../apps/web/src/styles/index.css) (`@theme`), `components/ui/*`                                                                                                                                                                                                                                                          |
| Section reorder / hide                                      | [`sortable.tsx`](../apps/web/src/features/editor/components/sortable.tsx), core `visibleSections`, `normalizeOrder`                                                                                                                                                                                                                           |
| CI is failing                                               | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [ci-cd.md](ci-cd.md); reproduce with `pnpm check:ci` (and `pnpm e2e`)                                                                                                                                                                                                              |
| Deploy or rollback                                          | [`deploy.yml`](../.github/workflows/deploy.yml), [`wrangler.jsonc`](../apps/web/wrangler.jsonc)                                                                                                                                                                                                                                               |
| Release notes or version                                    | [`release-please-config.json`](../release-please-config.json), [`release.yml`](../.github/workflows/release.yml)                                                                                                                                                                                                                              |
| Bundle too big                                              | [`scripts/check-bundle-size.mjs`](../scripts/check-bundle-size.mjs), [`vite.config.ts`](../apps/web/vite.config.ts)                                                                                                                                                                                                                           |
| The terminal (agent) workflow                               | [`.claude/skills/tailor-application`](../.claude/skills/tailor-application/SKILL.md), [`.claude/agents`](../.claude/agents)                                                                                                                                                                                                                   |

## Key design decisions and gotchas

These are the things that surprise people. Each links to the code that implements it.

### No server, direct provider calls

LaTeX cannot run in a Worker and a proxy would handle users' keys, so the Worker only serves static files ([`wrangler.jsonc`](../apps/web/wrangler.jsonc)). Anthropic is called with the `anthropic-dangerous-direct-browser-access` header; Gemini takes the key in `x-goog-api-key`; the others use a Bearer header. Keys are never put in URLs. OpenRouter is called without `response_format`; the other OpenAI-compatible providers send `json_object`. Groq is the default provider and an empty Model field resolves to its default, `openai/gpt-oss-120b`; 429 and 503 replies are retried briefly, honouring `Retry-After`.

### Zod everywhere, and lenient

Model output and persisted state are parsed with schemas in core. They use defaults and `.catch` so a missing field never crashes the app, and `completeJson` retries once, feeding the validation error back to the model. [`PersistedWizardSchema`](../apps/web/src/stores/wizard.ts) wraps every persisted field in `.catch(default)` and the store's `merge` parses the stored blob, so a corrupted or old draft degrades to defaults instead of breaking the app. Storage keys are versioned (`rf.wizard.v1`); a breaking schema change needs a new key or a tolerant schema.

### The PDF is the preview

[`renderPdf`](../apps/web/src/features/pdf/render.ts) builds a real PDF with `@react-pdf/renderer` (lazy-loaded so it stays out of the entry bundle). The preview is that same PDF drawn by pdf.js, with an invisible text layer on top, so what you see is exactly what you download, and the text is real and selectable (good for ATS). There is no separate HTML layout that could drift.

### Fit to one page is a search, not a CSS trick

With `layout.fit` on, `renderPdf` builds at scale 1, and if it is more than one page it builds at the smallest scale (`FIT_SCALES`, 1 down to 0.7 in 0.03 steps), then **binary-searches** the largest scale that fits. This works because page count never rises as scale falls. `scaleTheme` shrinks spacing and margins freely but stops body text at `MIN_BODY_PT` (9 pt) and margins at `MIN_PAD_PT`; if it still overflows the result is `fit: "overflow"` and the preview suggests the tighten flow or trimming content. Pages are counted by reading `/Count` from the PDF page tree ([`pages.ts`](../apps/web/src/features/pdf/pages.ts)), which relies on the writer leaving that tree uncompressed.

### `simplifyForPdf` and the WinAnsi limit

The built-in PDF fonts (Times, Helvetica) only cover Windows-1252, which keeps the file tiny and parseable. [`simplifyForPdf`](../apps/web/src/features/pdf/text.ts) maps what it can (arrows to `->`, non-breaking spaces, diacritics stripped when the base letter is in range), drops zero-width characters silently, and reports anything else in `lost` so the UI can warn instead of printing boxes. If you want to support more scripts you need embedded fonts, which is a deliberate trade-off against size and simplicity. Everything is simplified in one place (`simplifyDeep` in `render.ts`) before drawing.

### The preview DOM is imperative

`PdfPreview` does not render pages through React. It paints canvases and text layers into a host `div` with `replaceChildren`, and only swaps them in when the new set is ready so nothing flashes. Stale runs are tracked with a `run.stale` flag and the pdf.js document is always destroyed in `finally`. Latest props needed inside event handlers are kept in a `live` ref. When changing it, think about races: a new render can start while an old one is still painting.

### Click-to-field mapping is text matching

There are no coordinates linking a PDF run to a form field. [`pick.ts`](../apps/web/src/features/pdf/pick.ts) groups text-layer runs into visual lines (aware of two-column templates), finds the section heading above the click, and matches the line text against [`buildFieldIndex`](../packages/core/src/rewrite/fields.ts), which lists every editable string with its form field id and, for bullets, its line index. Indexes are **original** array indexes so blank entries (which the PDF prunes) do not shift anything. Headings are matched with spaces removed because some templates letter-space them. A wrapped bullet is retried joined with its neighbour line. Facts (dates, employers, schools) only navigate; only the summary and bullets can be rewritten.

### `ResumeForm` remounts by key

The form (react-hook-form) is the source of truth while mounted and copies valid values to the wizard store on each change. When the resume changes from outside the form (new generation, adding a suggested project, undoing an AI edit), the store bumps `resumeRev` and `EditorStep` renders `<ResumeForm key={rev} />`, so the form reloads from the store. Use `replaceResume` (which bumps `resumeRev`) for external replacements and `setResume` for edits that came from the form. Similarly `settings.epoch` keys the wizard so "Clear all data" resets every form.

### The focus store

[`stores/focus.ts`](../apps/web/src/stores/focus.ts) is a small non-persisted channel between the preview and the form. `requestFocus(fieldId, line)` posts a request with a `nonce`; `ResumeForm` unhides the section if needed, waits (up to about 60 frames) for the element with id `fieldElementId(fieldId)`, focuses it, selects the line, scrolls and flashes it, then calls `settle(nonce)`. The form also registers a `bridge.applyText` so an accepted rewrite updates the form (not just the store), which keeps the form, the store and the preview consistent.

### Fact checks live in code, not prompts

Prompts ask the model not to invent things, but [`checkRewrite`](../packages/core/src/tighten/tighten.ts) and [`checkFieldRewrite`](../packages/core/src/rewrite/rewrite.ts) enforce it: every number and named thing (tools, acronyms, companies) in the original must survive, and none may appear that the resume does not already contain. Rejected edits are counted and shown to the user. Any new AI editing flow must run its output through a check like this.

### Keyword drafts and the heuristic guard

The AI may write a keyword into the resume only from the user's own material. [`draftBlockedReason`](../packages/core/src/keywords/draft.ts) refuses to call the model unless there are evidence lines from the resume or profile, or a note the user attested to ("I have real experience") with at least a few words. The reply then goes through `checkKeywordDraft`: one clean line, contains the keyword, no number or named thing the sources lack, no overclaim words (expert, production, led, years...) the sources lack, little new wording, and every fact of a reworded original preserved. The user then sees a diff and chooses Accept or Reject, with Undo afterwards. **The guard is a heuristic, not a proof.** It catches invented numbers, tools and rank claims, but it cannot judge whether a sentence is semantically true. That is why the human-accepted diff is part of the design and not optional. Any new AI-writing feature needs both layers.

### Question ids are answer keys

Interview answers are stored as `answers[question.id]` in the wizard store, and `interviewProgress` and `interviewNoteFor` look questions up the same way. `buildInterview` therefore assigns ids itself (`kw-1`, `kw-2`, ... for keyword questions and `q1`, `q2` for the model's extras) and never trusts the model's ids, which can repeat or collide. If you add a new source of questions, keep ids unique and stable within one analysis; a new analysis clears answers because the ids restart.

### Matching is deterministic, not the model's opinion

Coverage and the interview's `gaps` come from `keywords/match.ts`, so the same resume always scores the same. Matching folds plurals and `-ing`/`-ed`, ignores filler ("experience with", "strong ... skills") and treats alias groups as equal. Aliases contain only true equivalents (an abbreviation or respelling): Docker does not evidence Kubernetes, and "Go" is left out because it is an ordinary word. `ats/score.ts` no longer exports `resumeText`; the keywords module has `resumeLines` and `indexText` instead.

### CSP and `data:` in `connect-src`

Production headers in [`_headers`](../apps/web/public/_headers) are strict. Notable entries: `connect-src` lists only the five provider origins plus the CDN and OCR language-data hosts; it includes `data:` because pdf.js and OCR fetch `data:` URLs; `script-src` allows `'wasm-unsafe-eval'` for OCR; `worker-src` allows `blob:`. A new network destination fails silently in production if you forget it. [`e2e/csp.spec.ts`](../apps/web/e2e/csp.spec.ts) reads the real header file and fails on any violation across the wizard, preview and download, so run it after touching anything that loads a resource.

### E2E server and the Vite lock

`pnpm e2e` runs `pnpm build && pnpm preview --port 4173 --strictPort` as its web server, with a single worker. A build rewrites `apps/web/dist`, so do not run it while another preview serves the same folder, and stop any stale preview on port 4173 (locally Playwright reuses an existing server). One machine-specific quirk: on the maintainer's machine a second Vite instance for the same project can be blocked by a lock, and `vite preview` accepts `--bypass-lock` to get past it. This is not a repository feature and most setups never see it. See [CONTRIBUTING.md](../CONTRIBUTING.md#running-the-end-to-end-tests).

### Tailwind v4 tokens

There is no `tailwind.config`. Tokens live in the `@theme` block of [`styles/index.css`](../apps/web/src/styles/index.css) (fonts, a warm neutral ramp that overrides `slate`, the signal-yellow `accent` scale, an easing curve). Dark mode is a class (`@custom-variant dark`) toggled from `settings.theme`. Prefer these tokens over arbitrary hex values. Note that PDF colours are separate: they come from `theme.ts` and `ACCENTS` in core, and every accent must reach 4.5:1 on white.

### Layout and the LaTeX export

`Layout` (template, accent, fit, section order, hidden sections) is persisted with the draft and shared: the PDF, the `.tex` export and the preview all call core's `visibleSections`, so reordering and hiding behave the same everywhere. The `.tex` export is a single design, so template and accent only affect the PDF.

### Dependency and bundle hygiene

knip fails on unused files, exports and dependencies; madge fails on circular imports; the bundle budget caps the entry chunk at 260 KB gzip. Heavy libraries (`@react-pdf/renderer`, `pdfjs-dist` text layer, `tesseract.js`) are dynamically imported.

## Glossary

| Term                       | Meaning                                                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ATS                        | Applicant tracking system: software that parses resumes and filters on keywords. We keep output single-text-layer and plain                                                                        |
| Analysis                   | First model result: the parsed `profile`, the `job` (must-have and nice-to-have keywords), `gaps` and interview `questions`. `finalizeAnalysis` recomputes gaps and questions from our own matcher |
| Generation                 | Second model result: tailored `resume`, `cover_letter`, `suggested_projects`                                                                                                                       |
| Freedom                    | How far the model may reframe: `strict` (restate only), `reframe` (re-angle real work), `bridge` (reframe plus project ideas for gaps)                                                             |
| Bridge / suggested project | A small real project proposed for a skill gap. The user must build it before it goes on the resume; it is added with a "(personal project)" label                                                  |
| Must-have / nice-to-have   | Keyword tiers extracted from the job description; must-haves weigh 3x in the ATS score                                                                                                             |
| Alias group                | Terms the matcher treats as the same keyword (`k8s` = `kubernetes`), in `keywords/aliases.ts`                                                                                                      |
| Evidence                   | Lines in the resume or profile that already support a keyword; the only material the AI may reword from, besides the user's own attested note                                                      |
| Skipped keyword            | A keyword the user marked "I have not used this"; it is never written into the resume or cover letter                                                                                              |
| Layout                     | Template, accent, fit toggle, section order and hidden sections                                                                                                                                    |
| Template                   | A `Theme` in `theme.ts` (`classic`, `harvard`, `modern`, `deedy`); `deedy` is two-column                                                                                                           |
| Accent                     | Colour for the name and headings (`ACCENTS`), or `auto` for the template's own                                                                                                                     |
| Fit                        | Shrinking spacing then text until the resume is one page, within readable floors                                                                                                                   |
| Tighten                    | AI flow that shortens lines so the resume fits; edits are fact-checked and accepted one by one                                                                                                     |
| Rewrite                    | AI flow that rewords one summary or bullet for the job; opened by double-clicking or selecting text in the preview                                                                                 |
| Field index                | `buildFieldIndex(resume)`: every editable string with its form field id, used to map preview text to form fields                                                                                   |
| Text layer                 | Invisible pdf.js spans over the preview canvas that make text clickable                                                                                                                            |
| Focus request              | A message in the focus store asking the form to reveal, focus and flash a field                                                                                                                    |
| `resumeRev` / `epoch`      | Counters that force the form (and wizard) to remount when state changes from outside                                                                                                               |
| WinAnsi                    | Windows-1252, the character set of the built-in PDF fonts                                                                                                                                          |
| `ci-gate`                  | The single required CI status check that aggregates all jobs                                                                                                                                       |
| release-please             | Bot that opens release PRs from Conventional Commits                                                                                                                                               |

## Your first contribution, traced

A good first issue: **add a new accent colour** (for example "Amber"). It touches core, a test and the UI without any AI or PDF internals. Trace it:

1. **Find it.** Search for `ACCENTS`: it is defined in [`schema/layout.ts`](../packages/core/src/schema/layout.ts) as `{ id, name, hex }` entries, and `AccentIdSchema` is built from it, so the new id is accepted everywhere a stored layout is parsed.
2. **Choose a hex that reads at 4.5:1 on white.** The test "all read at 4.5:1 or better on white" in [`layout.test.ts`](../packages/core/src/schema/layout.test.ts) will fail otherwise. A dark amber such as `#b45309` is a plausible starting point; check it with the test.
3. **Add the entry** to `ACCENTS`. Nothing else in the UI needs changing: [`ColorPicker.tsx`](../apps/web/src/features/pdf/ColorPicker.tsx) maps over the list, and `themeFor` in [`theme.ts`](../apps/web/src/features/pdf/theme.ts) applies `accentHex(layout.accent)` to the name and headings (and Classic's rule).
4. **Test it.** Run `pnpm test` (the contrast test covers your colour). Optionally add a case to [`theme.test.ts`](../apps/web/src/features/pdf/theme.test.ts) that `themeFor({ ...DEFAULT_LAYOUT, accent: "amber" })` returns the colour.
5. **See it.** `pnpm dev`, run the wizard with a fake resume (or load a draft), open the editor and pick the colour; the PDF preview re-renders after the debounce.
6. **Check and commit.** `pnpm check`, then `git commit -m "feat(pdf): add an amber accent colour"`. The commit-msg hook validates the message.
7. **Open the PR** using the template; paste a screenshot made with fake data. CI runs, then a maintainer reviews.

Other first-issue-sized changes: add an alias group to [`keywords/aliases.ts`](../packages/core/src/keywords/aliases.ts) (with a case in `match.test.ts`), add a character to the `simplifyForPdf` replacement table (with a test in [`text.test.ts`](../apps/web/src/features/pdf/text.test.ts)), improve an error message in [`errors.ts`](../packages/core/src/llm/errors.ts), add a test for an uncovered branch in [`ats/score.ts`](../packages/core/src/ats/score.ts), or fix a typo in the docs.
