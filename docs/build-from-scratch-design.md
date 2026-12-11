# Build from scratch: design

Status: proposal, not implemented. Scope: a second way in to Resume Forge for people with no resume, only notes. The tailoring flow stays the hero product.

Mockup: [design/build-from-scratch-mockup.html](design/build-from-scratch-mockup.html) (static, not wired into the app).

## 1. Verdict

**Feasible, and most of it already exists.** The editor, PDF, templates, layout, tighten, rewrite and keyword machinery do not care where a `Resume` came from. What is new is a front half: notes in, a checked structured draft out. That needs **one new core module, three new web steps, and small track-aware changes to the wizard**. No change to `ResumeSchema` is needed for v1.

### Reuse map (verified by reading the code)

| Existing piece                                                             | File                                       | Reuse in the new path                                                                                                                                     |
| -------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ResumeSchema`, `AnalysisSchema`, `JobSchema` (lenient defaults)           | `packages/core/src/schema/resume.ts`       | Extraction output is an `Analysis`: `profile` from notes, `job` from the optional JD. `JobSchema.parse({})` already gives an empty job.                   |
| `finalizeAnalysis`, `planKeywordQuestions`, `buildInterview`               | `packages/core/src/keywords/questions.ts`  | Works unchanged. With an empty job `scoreResume` has no hits, so there are zero keyword questions; with a JD you get the full keyword interview for free. |
| `completeJson` (Zod parse + one retry)                                     | `packages/core/src/llm/client.ts`          | Every new call.                                                                                                                                           |
| `extractFacts`, `checkRewrite`, collect/apply/vet edit pattern             | `packages/core/src/tighten/tighten.ts`     | The polish step copies the tighten pattern: id'd targets, model returns edits, code vets each one.                                                        |
| `checkKeywordDraft` and its `OVERCLAIM` / `GLUE` lists                     | `packages/core/src/keywords/draft.ts`      | The right guard for "is this line supported by the notes". Needs `OVERCLAIM` exported (one-line change) or the check generalised.                         |
| `checkFieldRewrite`                                                        | `packages/core/src/rewrite/rewrite.ts`     | Unchanged; keeps working in the editor. Its private `resumeText()` is worth exporting for the "tailor this" bridge.                                       |
| `findEvidence(keyword, resume, {originalText})`                            | `packages/core/src/keywords/evidence.ts`   | Pass the notes as `originalText` and the ATS keyword dialog quotes the user's own notes as evidence.                                                      |
| `LayoutSchema` (`order`, `hidden`), `sectionHasContent`, `visibleSections` | `packages/core/src/schema/layout.ts`       | Section picking is just an initial `layout.order` + `layout.hidden`. No new layout fields.                                                                |
| `useWizard.setGeneration(g, job)`                                          | `apps/web/src/stores/wizard.ts`            | Handoff into the editor. Already accepts `job: null`.                                                                                                     |
| `ProviderStep`, `RunPanel`, `friendlyError`, `Stepper`, `Card`, `Button`   | `apps/web/src/...`                         | The AI key step and all loading/error states.                                                                                                             |
| `EditorStep` + `AtsPanel`                                                  | `apps/web/src/features/editor/components/` | `{job && <AtsPanel/>}` and `if (report.hits.length === 0) return null` already hide the panel with no JD.                                                 |
| `useTighten`, `useRewrite`, `useKeywordDraft`                              | `apps/web/src/features/*`                  | Already take `job` as optional (`job ?? JobSchema.parse({})`, `tightenPrompt(targets, job)`).                                                             |
| `mockLlm`                                                                  | `apps/web/e2e/helpers.ts`                  | Extend with two new payloads, routed by system-prompt text.                                                                                               |

### What is genuinely new

1. **Notes extraction prompt** (notes are not a resume; the current `ANALYZE_SYSTEM` says "Given a resume" and "parsed faithfully").
2. **Extraction verifier**: a deterministic check that every employer, school, degree, title and date the model extracted actually appears in the notes; unsupported ones are blanked and flagged.
3. **Gap planner for notes**: deterministic questions for missing dates/employers/contact and vague bullets.
4. **Polish step**: id-based rewriting of bullets and summary with a per-line truth guard; facts (role, company, dates, school, degree) are copied by code, never re-emitted by the model.
5. **Section presets** (student / career changer / experienced) as data.
6. **Web**: a `track` in the wizard, three lazy-loaded steps (Notes, Sections, Review), and a small build store.

### What breaks or reads wrong with no JD (verified)

| Area                            | Today                                                                                                                                                                                  | Needed                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Gating                          | `canEnter("key")` requires `jobText >= 30`; `canEnter("editor")` requires the whole tailor chain (`stores/gating.ts`). A built resume would be clamped back to step 1 by `WizardPage`. | Track-aware gating.                                                                                                                      |
| Editor entry                    | `hasGeneration` needs `resume && coverLetter` (`app/useGate.ts`); `EditorStep` returns `null` without a letter.                                                                        | Hand off `CoverLetterSchema.parse({})` when there is no JD.                                                                              |
| Cover letter tab                | Always shown. A letter with no recipient or role is pointless.                                                                                                                         | Hide the tab when `job === null`.                                                                                                        |
| ATS panel                       | Hidden (job null). OK, but the user loses the "ATS" promise.                                                                                                                           | v1: a quiet "Add a target job to check keywords" link (the tailor bridge). Optional: deterministic ATS basics checks (section 6, WP-C2). |
| Keyword interview               | Empty question list, fine.                                                                                                                                                             | Nothing.                                                                                                                                 |
| Gap analysis (`gaps`)           | Empty, fine.                                                                                                                                                                           | Nothing.                                                                                                                                 |
| Rewrite popover                 | Labelled "Rewrite for this job"; `REWRITE_FIELD_SYSTEM` says "fits a target job better". Works with an empty job, reads oddly.                                                         | Copy "Improve this line" when no job; one prompt branch in `rewriteFieldPrompt`.                                                         |
| Freedom (strict/reframe/bridge) | Job-centric; bridge needs gaps.                                                                                                                                                        | Not shown in the build track. Polish has one fixed rule set.                                                                             |
| Suggested projects              | Empty without gaps.                                                                                                                                                                    | Nothing.                                                                                                                                 |

### Schema changes

- `ResumeSchema`, `AnalysisSchema`, `LayoutSchema`: **none for v1**.
- `PersistedWizardSchema` (web): add `track: z.enum(["tailor","build"]).catch("tailor")` and `origin: z.enum(["tailor","build"]).nullable().catch(null)` (which track produced the resume in the editor). `.catch` keeps old persisted state loading.
- `StepSchema`: becomes the union of both tracks' steps, `.catch("resume")` unchanged.
- New core schemas: `PolishResponseSchema` (section 2). Extraction reuses `AnalysisSchema`.
- **Custom sections (volunteering, awards, languages) are not supported by `ResumeSchema`/`SECTION_IDS`.** Adding them touches the schema, layout, all four PDF templates (`features/pdf/documents.tsx`), `tex.ts`, `ResumeForm`, click-to-edit (`rewrite/fields.ts`), ATS lines and tighten targets. Out of v1; see decision D1.

## 2. Truthfulness design

Principle: **extract, verify, ask, then polish**. The model never gets to restate a fact; it only rewords lines whose facts code can check against the user's own words.

```
notes (+ optional JD)
  -> extract (LLM, Analysis)            facts and raw lines, nothing added
  -> verifyExtraction (code)            unsupported facts blanked + flagged
  -> planNoteQuestions (code)           missing dates/employers/contact, vague claims
  -> Review (user)                      corrects facts, answers or skips questions
  -> polish (LLM, id'd edits)           rewords bullets/summary only
  -> vetPolish (code)                   per-line guard; failures keep the user's wording
  -> applyPolish (code) -> Resume -> editor
```

### Proposed core API (`packages/core/src/build/`)

| File         | Export                                                                                                                                                     | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notes.ts`   | `EXTRACT_NOTES_SYSTEM`, `buildExtractUser(notes, jobText?)`                                                                                                | Prompt: "Turn these notes into the JSON shape. Copy facts verbatim. Leave a field empty when the notes do not say it. Never infer dates from durations ('2 years'), never name an employer the notes do not name, never add metrics. Each bullet is one thing the notes say the person did." Returns `AnalysisSchema` (job empty if no JD). Clip to 24k chars like `features/interview/prompts.ts`.                                                                                                                                         |
| `verify.ts`  | `verifyExtraction(profile, material): { profile, flags: NoteFlag[] }`                                                                                      | For each experience/education/project entry: `company`, `school`, `degree`, `role` must have their significant tokens present in the notes (`tokenize`/`keywordKeys` from `keywords/match.ts`); every number in `dates` must appear in the notes (`extractFacts`). Bullets: no number or name absent from the notes (`extractFacts`). Unsupported values are **blanked**, not kept, and become a flag (`kind: "unsupported"`). Contact fields: email/phone/URL must appear literally.                                                       |
| `gaps.ts`    | `planNoteQuestions(profile, flags, max?)`, `findVagueBullets(profile)`                                                                                     | Deterministic questions, one per entry, grouped: "When did you work at Blue Bottle? (e.g. Jun 2023 - Aug 2024)", "What did you do as a Barista? A few words is enough." Vague = filler openers ("helped with", "worked on", "responsible for", "various", "assisted") or no verb/tool/object. Vague bullets get an **optional** question ("What changed because of this? Skip if you are not sure"), never a demanded metric. Ids `note-1..n` so they never collide with `kw-n`/`qn`. Combine with `planKeywordQuestions` when a JD exists. |
| `polish.ts`  | `collectPolishTargets(resume)`, `polishPrompt(targets, ctx)`, `PolishResponseSchema`, `vetPolish(targets, res, material)`, `applyPolish(resume, accepted)` | Mirrors tighten. Targets: summary (may be empty: "write one from the facts below") and every bullet, by id (`experience.0.bullets.1`). The model returns `{edits:[{id,text}], summary, skills:[{category,items}], cover_letter?}`. Roles, companies, dates, schools, degrees are **not in the response schema** at all, so the model cannot change them.                                                                                                                                                                                    |
| `polish.ts`  | `checkPolishedLine(original, polished, material)`                                                                                                          | Built from `checkKeywordDraft` minus the keyword requirement: one line, no markdown, no first person, no number or name not in `material` (notes + answers + entry context), no `OVERCLAIM` word ("led", "improved", "production", "years", "expert") not in material, novel-word budget. Keeps every number and name of the original (as `checkRewrite`).                                                                                                                                                                                  |
| `polish.ts`  | `vetSkills(skills, material)`                                                                                                                              | Keeps only items whose `keywordKeys` match something in the notes or answers. Dropped items are counted, never shown.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `presets.ts` | `SECTION_PRESETS`, `presetLayout(id)`                                                                                                                      | Data only, see section 3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

`material` = the notes text + the user's answers + the corrected profile from Review. A failed polished line **falls back to the user's extracted line** (truthful by construction); a failed summary falls back to empty, flagged "Write a summary, or ask AI again". The result toast reports both: "Drafted 12 lines. 2 kept in your words because the AI added things your notes don't say."

Rules carried over from the project: never invent employers, titles, dates, degrees, certifications or metrics; never add production claims; gaps are asked, not filled. Bridge-style personal projects are not offered in this path (no JD gaps to bridge); with a JD, the existing keyword dialog's "mark as a gap" covers it.

**Extraction is the riskier call**: a model "parsing" messy notes can merge two jobs, or turn "did some freelance stuff" into "Freelance Developer, Self-employed". `verifyExtraction` catches invented names and dates; it cannot catch a mis-assignment (bullet under the wrong role). That is what the Review step is for.

## 3. UX flow

### Tracks and steps

| #   | Tailor (unchanged) | Build (new)                     |
| --- | ------------------ | ------------------------------- |
| 1   | Resume             | Notes                           |
| 2   | Job                | Sections (incl. optional job)   |
| 3   | AI key             | AI key ("Read my notes")        |
| 4   | Interview          | Review (understood + questions) |
| 5   | Editor             | Editor                          |

Same length, same stepper, same Back/Next bar. The stepper reads `TRACK_STEPS[track]` and per-track labels. Gates for build:

- `notes`: always. `sections`: notes >= 50 chars. `key`: sections and (no JD or JD >= 30 chars). `review`: key and extraction exists. `editor`: review and `origin === "build"` generation exists.

### Entry: one primary action, one quiet door

- The first screen stays the tailor hero: same h1 ("Tailor your resume to any job, honestly."), same card. Under the subtitle, one text link: **"No resume yet? Build one from your notes"** with an arrow. It sets `track = "build"`, step `notes`.
- Deep link `/build` (route in `App.tsx`) does the same, so the owner can send a friend a single URL.
- In the build track, the Notes step carries the mirror link: "Have a resume already? Tailor it instead".
- Rejected: a segmented "Tailor / Build" control or two equal cards on the first screen. Both make every hero user make a choice they do not need, and two same-size cards are the generic template (Impeccable craft floor). No modal.

### Step 1: Notes

- h1 **"Start from your notes."** Sub: "Paste everything: jobs, internships, projects, school, skills, links. Any order, any shape. We only use what you write here, and we ask before filling any gap."
- One large textarea (sans, not mono: this is prose), label "Your notes", char count hint like `ResumeStep`.
- Ghost button **"Insert an outline"** (only when empty or on request): inserts plain headings (Jobs and internships: role, where, when, what you did / Projects / Education / Skills / Contact). It helps students and blank-page users without forcing a form.
- `<details>` "See an example" showing 6 lines of realistic messy notes.
- Privacy line reused from `ResumeStep`.
- Hint under 50 chars: "Add at least 50 characters. A few lines about school and one project is enough."

### Step 2: Sections (and optional job)

- h1 **"What should your resume include?"**
- Preset segmented control (a real one-of-three choice): **Student or new grad** / **Changing careers** / **Experienced**. Proposed default: "Experienced", with no guessing from the notes (decision D4).
- Below: the six sections as rows (checkbox, name, one-line hint, up/down buttons). Changing a row turns the preset into "Custom".

| Preset             | Order (visible)                                  | Hidden by default                                 |
| ------------------ | ------------------------------------------------ | ------------------------------------------------- |
| Student / new grad | Education, Projects, Experience, Skills          | Summary, Certifications (shown if notes have any) |
| Changing careers   | Summary, Skills, Projects, Experience, Education | Certifications                                    |
| Experienced        | Summary, Experience, Skills, Education           | Projects, Certifications                          |

- Disclosure, closed by default: **"Aiming at a specific job? (optional)"** opens a JD textarea. Copy: "Add the posting to get the keyword check and a cover letter. Skip it for a general resume."
- Volunteering, leadership, awards: hint line "Volunteering and leadership go under Experience; awards under Certifications" until D1 is decided.

### Step 3: AI key

`ProviderStep` unchanged. Primary button "Read my notes". Pending: "Reading your notes...". On success, toast "Here's what we understood. Check it before we draft." and go to Review.

### Step 4: Review ("what we understood")

- h1 **"Here's what we understood."** Sub: "Fix anything we got wrong. Blank fields stay blank on your resume: we never guess dates, employers or numbers."
- A status line: "3 things to check" (count of flags + questions), not a big metric.
- One compact row per entry, in the chosen section order: **Role · Company · Dates** as inline inputs, then the raw extracted bullets as editable lines. Missing facts show as an amber tinted "Add dates" field, with a "Leave blank" option. Flags sit **on the entry they concern** (not a separate question list), e.g. "We couldn't find 'Self-employed' in your notes, so we left it blank."
- Vague bullet: inline optional prompt "What changed because of this? Skip if unsure." Answers are material for polish.
- With a JD: the existing keyword questions appear in a second block ("The job asks for these"), same component behaviour as `InterviewStep` (answer or "I have not used this").
- Primary **"Draft my resume"**. If an editor resume from the other track exists: one line above the button, "This replaces the resume in your editor. Download it first to keep it."
- Pending: "Drafting from your notes..." (RunPanel skeleton). Success: toast with the vetting counts, go to Editor.

### Step 5: Editor

Unchanged, except with no JD: no cover letter tab, rewrite copy "Improve this line", and a small card in place of the ATS panel: **"Applying somewhere? Tailor this resume to a job"**. It copies the resume as plain text into `resumeText`, switches to the tailor track at the Job step. This is the clean bridge between the doors.

### States

| State                        | Behaviour                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty notes                  | Outline button + example; Next disabled with the char hint.                                                                                       |
| Extraction found nothing     | Review shows: "We couldn't find any roles, projects or schooling in your notes. Add where you worked or studied and roughly when." Back to Notes. |
| Extraction call fails        | `RunPanel` error + retry (`friendlyError`), as today.                                                                                             |
| Every polished line rejected | Resume uses the user's own lines; toast says so. Never blocks.                                                                                    |
| JD text 1-29 chars           | Inline hint "Paste the full posting, or clear this box"; Next disabled.                                                                           |
| Returning user               | Track and step persist; the stepper clamps as today.                                                                                              |

### Little experience and messy notes

- **Student / first job**: the Student preset leads with Education and Projects; class projects, clubs and part-time jobs are valid entries. A role with no bullets stays without bullets plus a question; the guard rejects padding like "Provided excellent customer service" if the notes do not say it. A short resume is honest, and `layout.fit` is irrelevant.
- **Messy notes** (run-ons, duplicates, LinkedIn paste, out of order): extraction dedupes and orders; dates are kept as written ("summer 2024"), never computed from durations; anything it cannot place is not dropped silently: the prompt returns it as a model question (max 2, already supported by `buildInterview`).

### Mobile

The stepper already shows only the active label below `xl`. Review rows stack (fields full width); up/down reorder buttons replace drag on the Sections step, so it works by touch and keyboard. Textareas use `rows` 12-14 as today.

## 4. Design decisions (Impeccable)

`.claude/skills/impeccable/` is present locally. I read only its markdown (`SKILL.md`, `reference/shape.md`, `operate.md`, `onboard.md`, `craft-floor.md`). I did **not** run `scripts/impeccable` (the Setup step's `context` launcher), so no PRODUCT.md/DESIGN.md context was loaded; neither file exists in the repo. Tokens come from `apps/web/src/styles/index.css` and the memory note on product principles.

Mode: **Operate** (a task tool). So: restraint, familiar controls, accent yellow (`accent-600` `#ffd60a`) only on the primary action and current step, Bricolage display only for h1/h2, Inter for everything else.

| Surface        | Decision                                                                                                                                                | Impeccable basis                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| First screen   | Hero untouched; one text-link door under the subtitle. No second card, no toggle, no modal.                                                             | Onboard: time to value, don't add ceremony; craft floor refuses same-size card pairs and modal-first.   |
| Notes input    | One textarea, sans not mono, optional outline insert and example in a disclosure. No required fields.                                                   | Onboard: empty states teach; respect intelligence. Craft floor: monospace is not a costume for prose.   |
| Section picker | Segmented control for the preset (true one-of-n), plain checkbox rows for sections, up/down buttons. Accent only on the selected preset.                | Operate: standard affordances over invented ones; every control has hover/focus/disabled.               |
| Review         | Read-first rows with inline inputs; flags tinted amber on the field, not a side bar; questions sit inside their entry; one status line, no hero number. | Craft floor bans one-sided border accents and the hero-metric template; Operate: skeletons for loading. |
| Copy           | Controls name actions: "Build one from your notes", "Read my notes", "Draft my resume", "Leave blank". Errors name problem and recovery.                | Craft floor "Copy"; clarify.                                                                            |
| Motion         | Reuse `animate-rise` / `.stagger`. No new choreography.                                                                                                 | Operate: 150-250 ms, state not decoration.                                                              |
| Eyebrows       | No kicker labels above headings (the current "1. Your current resume" CardTitle is a card title, fine).                                                 | Craft floor ban.                                                                                        |

## 5. Options and recommendation

|                   | A. Track in the existing wizard                                                                                                                                          | B. Separate `/build` app flow, converge at editor                                                          | C. Treat notes as the "resume" input                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Idea              | `track` field; per-track step lists and gates; build steps lazy-loaded; shared editor.                                                                                   | Own route, store and stepper; writes into `useWizard` at the end.                                          | Paste notes into the Resume step; make JD optional.                                 |
| Complexity        | Medium. Gating, Stepper and WizardPage become track-aware.                                                                                                               | Medium-high. Duplicates the step shell, back/next bar, stepper, key step; editor gating still must change. | Low.                                                                                |
| Risk to hero flow | Low-medium: touches `gating.ts`, `useGate.ts`, `Stepper.tsx`, `WizardPage.tsx`, but with `track` defaulting to `"tailor"` every existing test and e2e path is unchanged. | Low in theory, but the editor gating and store still change, so the risk is similar with more code.        | **High**: hero copy, the JD requirement and `ANALYZE_SYSTEM` all bend to fit notes. |
| UX clarity        | High: one product, same stepper and rhythm, two doors.                                                                                                                   | Medium: feels like a second product; two navigation shells.                                                | Low: no section picking, no review, a "Resume" step that is not a resume.           |
| Truthfulness      | Full extract-verify-ask-polish.                                                                                                                                          | Same.                                                                                                      | Weak: the generate prompt's REFRAME assumes a real resume.                          |
| Test impact       | New unit tests in core, gating tests extended, one new e2e spec. Existing tests untouched.                                                                               | Same plus duplicated shell tests.                                                                          | Modifies existing tests.                                                            |

**Recommendation: A.** The `/build` deep link from B is kept as a two-line route that just sets the track. C is rejected on truthfulness and hero clarity.

## 6. Implementation plan

Work packages are split by disjoint files. The only shared touch points are `packages/core/src/index.ts` (one export line, owned by WP-C1) and `apps/web/e2e/helpers.ts` (owned by WP-E).

| WP                                                        | Scope (files)                                                                                                                                                                                                                                                                                                                                                                                                             | Size                     | Depends on                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------- |
| **C1 core: build module**                                 | New `packages/core/src/build/{notes,verify,gaps,polish,presets}.ts` + tests; export `OVERCLAIM` from `keywords/draft.ts`; export `resumeToText` from `rewrite/rewrite.ts`; `index.ts` export.                                                                                                                                                                                                                             | L (~600 LOC + ~500 test) | none                                    |
| **C2 core: rewrite without a job, ATS basics (optional)** | `rewrite/rewrite.ts` prompt branch when job is empty; optional `ats/basics.ts` (contact present, dates on roles, standard headings, single-column template).                                                                                                                                                                                                                                                              | S / M                    | none                                    |
| **W1 web: tracks**                                        | `stores/wizard.ts` (`track`, `origin`, union `StepSchema`, `setTrack`), `stores/gating.ts` (`TRACK_STEPS`, track-aware `canEnter`/`nextStep`/`prevStep`/`lockedReason`), `app/useGate.ts`, `app/components/Stepper.tsx` labels, `WizardPage.tsx` branch with `React.lazy`, `App.tsx` `/build` route, `ClearDataDialog` resets the build store. Gating unit tests.                                                         | M                        | interface of W2 (agree component names) |
| **W2 web: build feature**                                 | New `features/build/`: `store.ts` (`rf.build.v1`: notes, preset, sections, jobText, extraction, answers), `NotesStep.tsx`, `SectionsStep.tsx`, `ReviewStep.tsx`, `useExtract.ts`, `usePolish.ts`, `BuildSteps.tsx` (lazy boundary). Component tests (Vitest + Testing Library, mocked `completeJson`).                                                                                                                    | L (~900 LOC + tests)     | C1 API (can stub)                       |
| **W3 web: editor with no job**                            | `EditorStep.tsx` (hide cover tab when `job === null`, tailor-bridge card), `RewritePopover.tsx` copy, `ResumeStep.tsx` door link.                                                                                                                                                                                                                                                                                         | S                        | W1 (`setTrack`)                         |
| **E e2e**                                                 | `e2e/helpers.ts`: detect extract and polish system prompts (they must **not** contain "resume strategist", "reword ONE line" or "ONE resume bullet", which current routing keys on; unknown prompts fall through to `generate`); add `reachBuildEditor`. New `e2e/build.spec.ts`: no-JD happy path, JD path shows ATS panel, unsupported employer is blanked and flagged, axe on each new step, existing specs unchanged. | M                        | W1-W3                                   |
| **D docs**                                                | `docs/architecture.md` data flow, `README.md`, `docs/codebase-tour.md`, `GuidePage.tsx` section.                                                                                                                                                                                                                                                                                                                          | S                        | after merge                             |

Order: C1, C2 and W1 in parallel; W2 against C1's types (stub until merged); W3 after W1; E last; D after.

### Tests

- **Core (Vitest)**: `verifyExtraction` blanks an employer/date absent from notes and keeps one present with different casing; `planNoteQuestions` asks for missing dates once per entry and never for a field the user marked "leave blank"; `checkPolishedLine` rejects added numbers, added tools, "led"/"improved" without support, first person; accepts a reworded line with the same facts; `vetSkills` drops unsupported items; `applyPolish` ignores unknown ids and never touches role/company/dates; presets produce valid `Layout` (parse with `LayoutSchema`). Keep core coverage thresholds.
- **Web**: gating table tests for both tracks; `track` defaults to `"tailor"` for old persisted state; Review shows flags on the right entry; no cover tab with `job: null`.
- **E2E**: as listed in WP-E, using `mockLlm` payloads.

### Bundle budget

Entry chunk is 248.0 KB gzip of 260 KB (measured with `scripts/check-bundle-size.mjs` on the current `dist`). Today `WizardPage.tsx` imports every step statically, so new steps would land in the entry chunk.

- Load the three build steps through one `React.lazy(() => import("@/features/build/BuildSteps.tsx"))`, rendered only when `track === "build"`.
- `@resume-forge/core` has `"sideEffects": false`, so `build/*` imported only from the lazy chunk should be split out with it (inferred; confirm with `pnpm build`).
- What stays in the entry: `track`/`origin` fields, track-aware gating, stepper labels, the door link, editor tweaks. Estimate under 2 KB gzip.
- Add a budget line for the lazy chunk (e.g. `build-*.js` at 30 KB) to `scripts/check-bundle-size.mjs`.

### Risks

| Risk                                                                          | Mitigation                                                                                                                                         |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extraction mis-assigns bullets between roles (verifier cannot see it).        | Review step is mandatory before drafting; rows are editable.                                                                                       |
| Verifier too strict (nicknames, "Google" vs "Alphabet", "Jan '24" vs "2024"). | Token-level match plus year normalisation ("'24" -> "24"/"2024"); a flagged field is blanked with an explanation, and the user types it in Review. |
| Polish guard rejects too much, so drafts look raw.                            | Fallback is still truthful; log rejection reasons in tests; tune `GLUE`/budget with real notes.                                                    |
| Single editor slot: building overwrites a tailored resume.                    | `origin` + one-line warning before "Draft my resume".                                                                                              |
| Gating refactor regresses the hero flow.                                      | `track` defaults to tailor; existing gating tests and e2e run unchanged in CI.                                                                     |
| Entry chunk creep.                                                            | Lazy boundary + budget line.                                                                                                                       |

### Verified vs inferred

- **Verified in code**: every file/function in the reuse table; the no-JD behaviour of `AtsPanel`, `useTighten`, `useRewrite`, `useKeywordDraft`, `finalizeAnalysis`; the gating chain; the editor's need for a cover letter; static step imports in `WizardPage`; fixed `SECTION_IDS`; `mockLlm` routing by system-prompt text; the 248.0 KB entry measurement.
- **Inferred, to confirm**: tree-shaking of `core/build` into the lazy chunk; how often extraction mis-assigns on real messy notes; guard tuning thresholds; LOC estimates.

### Decisions for the owner

- **D1 Custom sections.** v1 maps volunteering/leadership to Experience and awards to Certifications. Later options: (a) per-section title override in `Layout` (small: `documents.tsx`, `tex.ts`, `ResumeForm`), or (b) real custom sections (large, touches the schema and all templates).
- **D2 Cover letter in the build track.** Only when a JD is given (recommended), or never in v1.
- **D3 One editor slot vs one per track.** Recommended: one slot with a warning.
- **D4 Default preset.** Ask with no default selected, or default to "Experienced".
- **D5 ATS basics checks with no JD** (WP-C2): ship in v1 or defer. They would also help the tailor track.
- **D6 PDF upload of notes** (e.g. a LinkedIn export through the existing `PdfDropzone`): out of v1 unless wanted.
