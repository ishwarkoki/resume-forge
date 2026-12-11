# Build from notes: implementation plan

Status: ready to execute. Implements option A of [build-from-scratch-design.md](build-from-scratch-design.md) with the owner's decisions (volunteering under Experience, awards under Certifications, cover letter only with a JD, one editor slot with a replace warning, default preset "Experienced"). Verified against the code on `feat/build-resume-from-notes` (7d60bc5).

**The rule above all**: every fact in the output comes from the notes, the user's answers, or a value the user typed or confirmed in Review. The model extracts and rewords; code checks every line; a failed line falls back to the user's own words.

## 0. Ground rules for every agent

- Own only the files listed for your WP. If you need a change elsewhere, write it in your handoff; do not edit.
- Code against the contracts in section 2 exactly (names, signatures, copy strings). If a contract is wrong, say so in the handoff and keep to it.
- Before handing off, `export PATH="$LOCALAPPDATA/node-bin:$PATH"`, then run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`. `knip` may flag exports used by a package that has not landed yet; the lead runs knip at integration. Never touch port 4199.
- Strict TS, no `any`, Zod for all external data, `void` for floating promises, `aria-hidden` on icons, dark-mode variants on every colour class.
- The tailor flow keeps its behaviour and DOM. Existing unit, component and e2e tests must pass unmodified, except the additions listed here.

## 1. Work packages and file ownership

| WP                              | Scope                                                                    | Files (C = create, M = modify)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Starts                                   |
| ------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **C1** core build module        | extract, verify, ask, polish, presets, helpers                           | C `packages/core/src/build/{types,paths,ground,notes,verify,gaps,polish,presets,contact,plain}.ts` and a `.test.ts` for each except `types.ts`; M `packages/core/src/keywords/draft.ts` (add `export` to `OVERCLAIM` and `GLUE`, nothing else); M `packages/core/src/index.ts` (10 export lines)                                                                                                                                                                                                                                             | now                                      |
| **W1** web shell                | tracks, store, gating, nav, routes, door link                            | M `apps/web/src/stores/{wizard,gating}.ts` and their tests; C `apps/web/src/stores/{build.ts,build.test.ts,editorSource.ts}`; M `apps/web/src/lib/storage.ts`; M `apps/web/src/app/{App.tsx,useGate.ts}`; M `apps/web/src/app/routes/{WizardPage.tsx,WizardPage.test.tsx}`; C `apps/web/src/app/routes/BuildRoute.tsx`; M `apps/web/src/app/components/{Stepper.tsx,ClearDataDialog.tsx}`; C `apps/web/src/app/components/{StepNav.tsx,LazyBoundary.tsx}`; M `apps/web/src/features/resume-input/components/ResumeStep.tsx` (door link only) | now                                      |
| **W2** build steps (lazy chunk) | Notes, Sections, key, Review UI and the two LLM hooks                    | C everything under `apps/web/src/features/build/` (see 2.5). The lead creates the `BuildSteps.tsx` stub in phase 0; W2 owns it from then on                                                                                                                                                                                                                                                                                                                                                                                                  | now (rebase on C1 + W1 before typecheck) |
| **W3** editor without a job     | cover tab, bridge, notes panel, rewrite wording, keyword evidence source | M `apps/web/src/features/editor/components/{EditorStep.tsx,EditorStep.test.tsx}`; C `apps/web/src/features/editor/components/{TailorBridge.tsx,NotesPanel.tsx}`; M `apps/web/src/features/rewrite/{RewritePopover.tsx,RewritePopover.test.tsx}`; M `apps/web/src/features/keywords/{KeywordDialog.tsx,KeywordDialog.test.tsx}`; M `packages/core/src/rewrite/{rewrite.ts,rewrite.test.ts}`                                                                                                                                                   | now (rebase on C1 + W1)                  |
| **E** e2e, budget, docs         | mocks, spec, bundle line, docs                                           | M `apps/web/e2e/helpers.ts`; C `apps/web/e2e/build.spec.ts`; M `scripts/check-bundle-size.mjs`; M `docs/architecture.md`, `docs/codebase-tour.md`, `README.md`                                                                                                                                                                                                                                                                                                                                                                               | now (write); run after all merge         |

No file appears twice. Nothing else is touched: not `ResumeSchema`, `LayoutSchema`, `prompts.ts`, `tighten.ts`, `useLlmCalls.ts`, `InterviewStep.tsx`, `JobStep.tsx`, `ProviderStep.tsx`, PDF/tex code or `GuidePage.tsx`.

## 2. Contracts

### 2.1 Core: `packages/core/src/build/types.ts` (C1, the shared schemas)

```ts
import { z } from "zod";
import { CoverLetterSchema, JobSchema, QuestionSchema, ResumeSchema } from "../schema/resume.ts";

/** Field paths, same style as rewrite/fields ids:
 * "summary" | "basics.{name|email|phone|location}"
 * | "experience.N.{role|company|location|dates}" | "projects.N.{name|tech|dates|link}"
 * | "education.N.{school|degree|location|dates|details}"
 * | "{experience|projects}.N.bullets.M" | "skills.N.items" (comma-joined) | "certifications.N" */
export type FieldPath = string;
/** "experience.N" | "projects.N" | "education.N" */
export type EntryKey = string;

export const NoteFlagSchema = z.object({
  id: z.string(), // "flag-1".. stable within one extraction
  kind: z.enum(["unsupported_value", "dropped_line", "dropped_skill"]),
  /** Field path (unsupported_value), entry key (dropped_line), "skills" (dropped_skill). */
  path: z.string(),
  /** What the model wrote that we removed, so the user can restore it if it is true. */
  value: z.string(),
  message: z.string(),
});
export const NoteQuestionSchema = z.object({
  id: z.string(), // "note-1".. never collides with "kw-N" / "qN"
  /** missing: an empty fact field, answered by typing into that field (no answer stored).
   *  no_bullets: an entry without lines; the answer becomes its bullets (user's own words).
   *  vague: optional; the answer is extra material for that bullet. model: model's own question. */
  kind: z.enum(["missing", "no_bullets", "vague", "model"]),
  path: z.string(), // field path (missing), entry key (no_bullets), bullet path (vague), "" (model)
  q: z.string(),
  placeholder: z.string().default(""),
  optional: z.boolean(),
});
/** Raw model reply to the extraction prompt. */
export const NotesExtractionSchema = z.object({
  profile: ResumeSchema.prefault({}),
  job: JobSchema.prefault({}),
  questions: z.array(QuestionSchema).default([]),
  unplaced: z.array(z.string()).default([]),
});
/** What the Review step shows: verified, never containing an unchecked fact. */
export const BuildExtractionSchema = z.object({
  profile: ResumeSchema,
  job: JobSchema.nullable(), // null when no JD was given
  flags: z.array(NoteFlagSchema).default([]),
  questions: z.array(NoteQuestionSchema).default([]),
  keywordQuestions: z.array(QuestionSchema).default([]), // planKeywordQuestions, JD only
});
export const PolishResponseSchema = z.object({
  edits: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
  summary: z.string().default(""),
  skills: z
    .array(z.object({ category: z.string().default(""), items: z.array(z.string()).default([]) }))
    .default([]),
  cover_letter: CoverLetterSchema.nullable().default(null),
});
export type NoteFlag = z.infer<typeof NoteFlagSchema>;
export type NoteQuestion = z.infer<typeof NoteQuestionSchema>;
export type NotesExtraction = z.infer<typeof NotesExtractionSchema>;
export type BuildExtraction = z.infer<typeof BuildExtractionSchema>;
export type PolishResponse = z.infer<typeof PolishResponseSchema>;
```

### 2.2 Core: function signatures (C1)

```ts
// paths.ts: pure, return new objects, ignore unknown paths
export function getField(r: Resume, path: FieldPath): string | undefined;
export function setField(r: Resume, path: FieldPath, value: string): Resume; // bullets.M with M === length appends
export function removeBullet(r: Resume, path: FieldPath): Resume;
export function removeEntries(r: Resume, keys: readonly EntryKey[]): Resume; // drops by original index
export function tidyLine(s: string): string; // trim, collapse spaces, strip "-", "*", "•", "1." markers, capitalise first letter

// ground.ts: the deterministic truth checks shared by verify and polish
export interface Ground {
  text: string;
  facts: Facts;
  words: ReadonlySet<string>;
  index: TextIndex;
  years: ReadonlySet<string>;
  digits: string;
  compact: string;
}
export function buildGround(parts: readonly string[]): Ground;
export function supportsName(g: Ground, value: string): boolean; // indexMatches(g.index, value) || every significant token in g.words
export function supportsDates(g: Ground, value: string): boolean; // see 3.3
export function supportsContact(g: Ground, kind: "email" | "phone" | "url", value: string): boolean;
export type GroundCheck = { ok: true } | { ok: false; reason: string };
export function checkGroundedLine(
  line: string,
  a: {
    kind: "bullet" | "summary";
    names: Ground;
    words: Ground;
    original?: string;
    budget: number;
  },
): GroundCheck;

// notes.ts
export const NOTES_MAX_CHARS = 24_000;
export const EXTRACT_NOTES_SYSTEM: string; // section 3.1, must start with the marker sentence
export function extractNotesPrompt(
  notes: string,
  jobText?: string,
): { system: string; user: string };

// verify.ts
export function verifyExtraction(
  profile: Resume,
  notes: string,
): { profile: Resume; flags: NoteFlag[] };
export function finishExtraction(
  raw: NotesExtraction,
  notes: string,
  jobText: string,
): BuildExtraction;
export function extractionIsEmpty(profile: Resume): boolean; // no filled experience/projects/education and no skills

// gaps.ts
export const MAX_NOTE_QUESTIONS = 8;
export function findVagueBullets(profile: Resume): FieldPath[];
export function planNoteQuestions(
  profile: Resume,
  opts?: {
    modelQuestions?: readonly Question[];
    unplaced?: readonly string[];
    max?: number;
  },
): NoteQuestion[];
export function unresolvedMissing(
  ex: BuildExtraction,
  blanks: readonly string[],
  removed: readonly string[],
): NoteQuestion[];
export function addAnswerBullets(
  profile: Resume,
  questions: readonly NoteQuestion[],
  answers: Readonly<Record<string, string>>,
): Resume;

// polish.ts
export interface PolishTarget {
  id: FieldPath;
  kind: "summary" | "bullet";
  text: string;
  under: string;
}
export function collectPolishTargets(
  profile: Resume,
  opts: { summary: boolean; removed: readonly EntryKey[] },
): PolishTarget[];
export interface PolishMaterial {
  global: Ground;
  entries: ReadonlyMap<EntryKey, Ground>;
}
export function buildPolishMaterial(a: {
  notes: string;
  profile: Resume;
  questions: readonly NoteQuestion[];
  keywordQuestions: readonly Question[];
  answers: Readonly<Record<string, string>>;
  skippedKeywords: readonly string[];
}): PolishMaterial;
export const POLISH_SYSTEM: string; // section 3.2, must start with the marker sentence
export function polishPrompt(a: {
  targets: readonly PolishTarget[];
  profile: Resume;
  notes: string;
  answers: readonly { question: string; answer: string }[];
  job: Job | null;
  jobText: string;
  skippedKeywords: readonly string[];
  summary: boolean;
}): { system: string; user: string };
export function checkPolishedLine(
  t: PolishTarget,
  polished: string,
  m: PolishMaterial,
): GroundCheck;
export function vetSkills(
  groups: PolishResponse["skills"],
  m: PolishMaterial,
  skipped: readonly string[],
): { skills: Resume["skills"]; dropped: number };
export function vetCoverLetter(
  l: CoverLetter | null,
  m: PolishMaterial,
  job: Job,
  jobText: string,
): { letter: CoverLetter; dropped: number };
export interface PolishOutcome {
  resume: Resume;
  coverLetter: CoverLetter | null; // null when no JD
  drafted: number;
  kept: number; // accepted lines / lines kept in the user's words
  summary: "polished" | "kept" | "none";
  skillsDropped: number;
  letter: "drafted" | "partial" | "empty" | "none";
  rejected: { id: string; reason: string }[];
}
export function finishPolish(a: {
  profile: Resume;
  targets: readonly PolishTarget[];
  response: PolishResponse | null; // null = no call made
  material: PolishMaterial;
  job: Job | null;
  jobText: string;
  removed: readonly EntryKey[];
  skippedKeywords: readonly string[];
}): PolishOutcome;

// presets.ts
export const PRESET_IDS = ["student", "career_change", "experienced"] as const;
export const PresetIdSchema = z.enum(PRESET_IDS);
export type PresetId = z.infer<typeof PresetIdSchema>;
export const DEFAULT_PRESET: PresetId = "experienced";
export const SECTION_PRESETS: Readonly<
  Record<PresetId, { label: string; order: readonly SectionId[]; hidden: readonly SectionId[] }>
>;
export function presetLayout(id: PresetId): { order: SectionId[]; hidden: SectionId[] };
export function presetFor(
  order: readonly SectionId[],
  hidden: readonly SectionId[],
): PresetId | "custom";

// contact.ts: literal matches only, never guessed
export function findContact(notes: string): { email: string; phone: string; links: Link[] };
export function manualResume(notes: string): Resume; // ResumeSchema.parse({ basics: findContact(notes) })

// plain.ts: for the "Tailor this resume" bridge (name, contact line, headings, entries, bullets as "- ")
export function resumeToPlainText(r: Resume): string;
```

Preset data (certifications are never hidden: `visibleSections` already skips empty sections, so awards show only when present):

| id              | label               | order                                                            | hidden   |
| --------------- | ------------------- | ---------------------------------------------------------------- | -------- |
| `student`       | Student or new grad | education, projects, experience, skills, certifications, summary | summary  |
| `career_change` | Changing careers    | summary, skills, projects, experience, education, certifications | (none)   |
| `experienced`   | Experienced         | summary, experience, skills, education, projects, certifications | projects |

`index.ts` adds `export * from "./build/<file>.ts";` for all ten files. `draft.ts`: `export const OVERCLAIM`, `export const GLUE`, no other change.

### 2.3 Web: wizard store, gating, nav (W1)

```ts
// stores/wizard.ts (additions; STEPS keeps its name and value = tailor steps)
export const BUILD_STEPS = ["notes", "sections", "key", "review", "editor"] as const;
export type TailorStep = (typeof STEPS)[number];
export type BuildStep = (typeof BUILD_STEPS)[number];
export type Step = TailorStep | BuildStep;
export const TrackSchema = z.enum(["tailor", "build"]);
export type Track = z.infer<typeof TrackSchema>;
export const TRACK_STEPS: Readonly<Record<Track, readonly Step[]>>;
// Persisted: step: z.enum([...STEPS, "notes", "sections", "review"]).catch("resume"),
//            track: TrackSchema.catch("tailor"), origin: TrackSchema.nullable().catch(null)
interface WizardState {
  track: Track;
  origin: Track | null;
  /** Switches track and jumps to its first step; no-op when already on it. */
  setTrack: (t: Track) => void;
  /** Editor handoff for the build track: sets origin "build", layout order/hidden, clears
   *  suggested/added projects, bumps resumeRev. coverLetter null => CoverLetterSchema.parse({}). */
  loadBuiltResume: (a: {
    resume: Resume;
    coverLetter: CoverLetter | null;
    job: Job | null;
    order: SectionId[];
    hidden: SectionId[];
  }) => void;
  /** Tailor bridge: resumeText = text, fileName "", usedOcr false, analysis null, answers {},
   *  skippedKeywords [], jobText = jobText ?? current, track "tailor", step "job". */
  startTailorFrom: (text: string, jobText?: string) => void;
}
// setGeneration additionally sets origin: "tailor". reset() restores track "tailor", origin null.

// stores/gating.ts (existing signatures keep working with the default track)
export const MIN_NOTES_CHARS = 50;
export interface BuildGateInput {
  notes: string;
  jobText: string;
  hasExtraction: boolean;
  hasBuildResume: boolean;
}
export interface GateInput {
  /* existing fields */ build?: BuildGateInput;
}
export function canEnter(step: Step, g: GateInput, track?: Track): boolean; // default "tailor"
export function lockedReason(step: Step, track?: Track): string;
export function stepIndex(step: Step, track?: Track): number;
export function nextStep(step: Step, track?: Track): Step | null;
export function prevStep(step: Step, track?: Track): Step | null;
export function prevAllowedStep(
  step: Step,
  track: Track,
  allowed: (s: Step) => boolean,
): Step | null;
```

Gates. Tailor: unchanged, except `hasGeneration = resume && coverLetter && origin !== "build"` (legacy `origin: null` still counts). Build:

| step     | allowed when                                                             | lockedReason                                  |
| -------- | ------------------------------------------------------------------------ | --------------------------------------------- |
| notes    | always                                                                   |                                               |
| sections | `notes.trim().length >= 50`                                              | Add your notes first                          |
| key      | sections, and JD empty or `>= 30` chars                                  | Paste the full job posting, or clear that box |
| review   | key and `hasExtraction`                                                  | Read your notes first                         |
| editor   | key and `hasBuildResume` (`resume && coverLetter && origin === "build"`) | Draft your resume first                       |

The editor does not require Review, so the no-AI path can reach it. A tailor-only step is never allowed in build, and the reverse holds too.

```ts
// stores/build.ts: persisted under STORAGE_KEYS.build = "rf.build.v1"; must not import wizard.ts
export interface BuildState {
  notes: string;
  preset: PresetId | "custom";
  order: SectionId[];
  hidden: SectionId[];
  jobOpen: boolean;
  jobText: string;
  extraction: BuildExtraction | null;
  answers: Record<string, string>;
  blanks: FieldPath[];
  removed: EntryKey[];
  dismissed: string[];
  skippedKeywords: string[];
  setNotes(t: string): void;
  setPreset(id: PresetId): void; // also sets order/hidden
  setSections(order: SectionId[], hidden: SectionId[]): void; // preset = presetFor(...)
  setJobOpen(o: boolean): void;
  setJobText(t: string): void;
  setExtraction(e: BuildExtraction): void; // resets answers, blanks, removed, dismissed, skippedKeywords
  setField(path: FieldPath, value: string): void; // on extraction.profile via core setField
  removeBullet(path: FieldPath): void;
  addBullet(entry: EntryKey): void;
  toggleBlank(path: FieldPath): void;
  toggleRemoved(entry: EntryKey): void;
  dismissFlag(id: string): void;
  setAnswer(id: string, v: string): void;
  setKeywordSkipped(k: string, skipped: boolean): void;
  reset(): void;
}
export const useBuild: UseBoundStore<StoreApi<BuildState>>; // persist with Zod merge, .catch on every field

// stores/editorSource.ts: where the editor's keyword tools find the user's own words
export interface EditorSource {
  profile: Resume | null;
  originalText: string;
  jobText: string;
  questions: Question[];
  answers: Record<string, string>;
}
export function useEditorSource(): EditorSource; // origin "build": extraction.profile, notes, build jobText, keywordQuestions, build answers; else today's wizard values

// app/components/StepNav.tsx: the existing Back/actions bar, extracted. With `note` undefined
// the DOM is byte-identical to today's bar in WizardPage.
export function StepNav(p: {
  onBack?: (() => void) | undefined;
  note?: ReactNode;
  children?: ReactNode;
}): JSX.Element;
// app/components/LazyBoundary.tsx: Suspense + error boundary for a lazy chunk
export function LazyBoundary(p: { children: ReactNode }): JSX.Element;
```

`WizardPage`: `current = TRACK_STEPS[track].includes(step) && allowed(step) ? step : furthest`. Tailor track renders today's JSX (bar now via `StepNav`). Build track: editor renders `<EditorStep />` + `StepNav` with Back to `prevAllowedStep`; every other step renders `<LazyBoundary><BuildSteps step={current} /></LazyBoundary>` and nothing else (BuildSteps owns its bar). Lazy import, keeping named exports:

```ts
const BuildSteps = lazy(() =>
  import("@/features/build/BuildSteps.tsx").then((m) => ({ default: m.BuildSteps })),
);
```

`BuildRoute` (`/build` in `App.tsx`, before `*`): in an effect, `setTrack("build")` then `navigate("/", { replace: true })`; renders null. Cloudflare's `not_found_handling: "single-page-application"` already serves it. `ClearDataDialog` also calls `useBuild.getState().reset()` and `safeRemove("local", STORAGE_KEYS.build)`. `Stepper` gets an optional `track` prop (default `"tailor"`) and per-track labels: Notes, Sections, AI key, Review, Editor.

### 2.4 Web: W3 contracts

- `rewriteFieldPrompt` picks `IMPROVE_FIELD_SYSTEM` when the job has no title, company or keywords. It must contain the exact phrase `reword ONE line` (e2e routing) and drop every job reference: "You reword ONE line of a resume so it reads clearer and stronger. ... Same facts ...". The other rules stay the same. `checkFieldRewrite` is unchanged.
- `EditorStep`: no "Cover letter" tab trigger or content when `job === null`. Replace `{job && <AtsPanel/>}` with `job ? <AtsPanel/> : <TailorBridge resume={resume} />`. When `origin === "build"`, render `<NotesPanel />` above `ResumeForm`.
- `TailorBridge({ resume }: { resume: Resume })`: calls `startTailorFrom(resumeToPlainText(resume), useBuild jobText || undefined)` and shows toast "Your resume is the starting point. Add the job next."
- `NotesPanel()`: `<details>` with summary "Your notes", read-only `whitespace-pre-wrap`, focusable scroll region (`tabIndex=0`, `role="region"`, `aria-label="Your notes"`).
- `RewritePopover`: when `job === null`, the dialog label and button read "Improve this line", and the pending text reads "Improving...".
- `KeywordDialog`: evidence, the JD sentence and interview notes come from `useEditorSource()` instead of `analysis`, `resumeText`, `jobText` and `answers`.

### 2.5 Web: W2 files (all under `apps/web/src/features/build/`)

`BuildSteps.tsx` (`export function BuildSteps({ step }: { step: "notes" | "sections" | "key" | "review" })`), `NotesStep.tsx`, `SectionsStep.tsx`, `BuildKeyStep.tsx`, `ReviewStep.tsx`, `ReviewEntry.tsx`, `KeywordQuestions.tsx`, `copy.ts` (outline, example, section hints), `review.ts` (`checkCount(ex, state): number`, pure), `useExtract.ts`, `usePolish.ts`, plus tests `NotesStep.test.tsx`, `SectionsStep.test.tsx`, `ReviewStep.test.tsx`, `BuildKeyStep.test.tsx`, `review.test.ts`, `usePolish.test.ts`. Hooks:

```ts
// useExtract: completeJson(getCfg(), { schema: NotesExtractionSchema, ...extractNotesPrompt(notes, jobText) })
//   -> finishExtraction(raw, notes, jobText) -> useBuild.setExtraction -> wizard.setStep("review")
// usePolish: profile = addAnswerBullets(ex.profile, ex.questions, answers)
//   targets = collectPolishTargets(profile, { summary: !hidden.includes("summary"), removed })
//   response = targets.length === 0 && !summary ? null : await completeJson(..PolishResponseSchema, polishPrompt(..))
//   out = finishPolish(..); letter date = todayLong() (features/interview/prompts.ts)
//   wizard.loadBuiltResume({ resume: out.resume, coverLetter: out.coverLetter, job: ex.job, order, hidden }); setStep("editor")
// Manual path (no key): wizard.loadBuiltResume({ resume: manualResume(notes), coverLetter: null, job: null, order, hidden })
```

W2 imports `@resume-forge/core` build functions only from inside `features/build/`. That keeps them in the lazy chunk.

## 3. Truthfulness: prompts, checks, rejection

Pipeline: notes (+JD) -> **extract** (LLM) -> **finishExtraction** (verify, blank, flag, plan questions) -> **Review** (user fixes, answers, restores, leaves out) -> **polish** (LLM, id'd lines only) -> **finishPolish** (per-line checks, fallbacks) -> editor.

### 3.1 Extraction prompt (C1, `EXTRACT_NOTES_SYSTEM`)

It must begin `You turn a person's own notes into resume data.` (e2e marker). It must not contain `resume strategist`, `reword ONE line` or `ONE resume bullet`. Rules to state:

- Return ONLY JSON `{"profile": <resume shape>, "job": {...}, "questions": [...], "unplaced": [...]}`.
- Copy facts **as written**: names, schools, titles, dates ("summer 2024" stays "summer 2024"). Never expand abbreviations ("UT Austin" stays). Never compute dates from durations ("2 years"). Never fill a field the notes do not state: leave it "".
- One bullet per thing the notes say the person did, in their words lightly cleaned. No new metrics, tools, outcomes, seniority or adjectives.
- Volunteering, clubs and leadership go in `experience` (role as written). Awards and certificates go in `certifications`. Class and personal projects go in `projects`.
- `summary` is "" unless the notes contain a self-description. `skills` holds only skills named in the notes.
- `unplaced`: note lines that cannot be placed (verbatim, max 5). `questions`: at most 2.
- `job`: only when a JOB block is given (short keyword spellings, as `ANALYZE_SYSTEM` asks). Otherwise empty.
- User message: `NOTES:\n<clipped notes>` plus, with a JD, `\n\nJOB DESCRIPTION:\n<clipped>`. Notes are clipped to `NOTES_MAX_CHARS`.

### 3.2 Polish prompt (C1, `POLISH_SYSTEM`)

It must begin `You polish resume lines written from a person's own notes.` (e2e marker). Rules:

- Return ONLY JSON `{"edits":[{"id","text"}],"summary":"","skills":[{"category","items"}],"cover_letter":null}`.
- Reword each LINE by id. Keep every number, name and tool exactly as written. Add nothing: no metrics, scale, outcomes, tools, employers, titles, dates, seniority, "led", "improved", "production", "expert" or "years" unless that line or its ANSWERS say it.
- Past-tense verb first (present tense for a current role), no first person, one line of at most 200 characters, no markdown or quotes. Leave out a line you cannot improve.
- `summary` (only when `want_summary`): 2 sentences built only from FACTS. No years of experience unless stated.
- `skills`: group only skills named in NOTES or ANSWERS. Never add one.
- With a JOB: use a job keyword's exact spelling only where the line or an answer already shows it. Never mention `skipped_keywords`. Write `cover_letter` (3 short paragraphs, 2 proof points from FACTS). Without a JOB, `cover_letter` is null.
- The user message is JSON `{lines:[{id,text,under}], facts:{roles, projects, education}, notes, answers, job?, job_description?, skipped_keywords, want_summary}`. Facts are context only and never appear as editable fields.

The response schema has **no** role, company, dates, school or degree fields, so the model cannot change them. Code copies them.

### 3.3 Deterministic checks (C1)

`buildGround(parts)` indexes: `extractFacts(text, true)`, `tokenize` word set, `indexText`, years (every `\d{4}`, plus `'24`/`’24` -> `2024`), digits-only string, and a lowercased compact string with no protocol, `www.` or spaces.

| Check                                                                                                                | Rule (fail => reject)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `supportsName` (company, school, degree, role, location, project name, tech, cert, basics.name/location, skill item) | `indexMatches(g.index, value)` (alias groups apply) or every `tokenize(value, false)` token is in `g.words`                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `supportsDates`                                                                                                      | each 4-digit year in `g.years`. `'24` maps to 2024. Other numbers in `g.facts.numbers`. Month and season words (3-letter prefix) in `g.words`. `present/current/now` only if the notes contain one of present, current, now, ongoing, still, today. Connectors `to/until/since/from/through/expected` are free. Any other word must be in `g.words`                                                                                                                                                                                                               |
| `supportsContact`                                                                                                    | email: lowercase substring of the notes. Phone: its digits are a substring of `g.digits` (7 or more digits). URL: compact form is a substring of `g.compact`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `checkGroundedLine` (shared core of `checkKeywordDraft` minus the keyword)                                           | non-empty, one line, no quotes/markdown/bullet marker, no first person, bullets at most 240 chars and summary at most 420 chars and 3 sentences. Every number in `names.facts.numbers` or the original. Every `extractFacts(line).names` in `names` or the original. Every `OVERCLAIM` token in `names.words` or the original. With an original: every number and name of the original survives, and length is at most `original * 1.5 + 40`. Novel words (4+ letters, not in `words.words`, not `GLUE` or `POLISH_GLUE`) at most `max(2, floor(words * budget))` |

`POLISH_GLUE` (polish.ts) adds neutral verbs to `GLUE`: organized, coordinated, handled, prepared, assisted, helped, collaborated, documented, presented, researched, learned, completed, participated, trained, served, taught. It never adds outcome or rank words.

**Verify (extraction)**, ground = notes only:

- Each fact field failing its check is **blanked**, with an `unsupported_value` flag: `We couldn't find "Self-employed" in your notes, so we left it blank.` The original value goes in `value`.
- A bullet or summary failing `checkGroundedLine` (budget 0.5, names = words = notes) is **removed**, with a `dropped_line` flag on its entry.
- Skill items failing `supportsName` are removed, with one `dropped_skill` flag listing them. Certifications failing are removed and flagged like bullets.
- Contact fields failing `supportsContact` (or `supportsName` for name/location) are blanked and flagged.
- Entries left fully empty are pruned (`pruneBlankEntries`) before questions are planned, so paths stay stable from then on.

**Questions** (`planNoteQuestions`), max 8 in this order:

1. `missing`: experience role, company or dates; education school or dates; basics name or email.
2. `no_bullets`: an experience or project with zero bullets, "What did you do as {role} at {company}? A few words is enough."
3. `model`: the model's questions, plus `unplaced` lines as "Your notes say "{line}". Where does it belong, and what did you do?". Max 2.
4. `vague` (optional): bullets starting with helped with, worked on, responsible for, assisted, various, or bullets under 4 words. "What changed because of this? Skip if you're not sure."

Never ask for a metric. `unresolvedMissing` excludes paths in `blanks` and entries in `removed`.

**Polish material**:

- `global` = notes + every answer (minus answers to keyword questions whose keywords are all skipped) + every fact field of the reviewed profile, which the user saw and accepted.
- `entries[key]` = that entry's fields and bullets + answers to its `no_bullets` and `vague` questions.
- Bullets use `names = entries[key]` and `words = global`, budget 0.3. So a tool from one project cannot migrate into another job's bullet.
- The summary uses `names = words = global`, budget 0.35.

**On rejection** (`finishPolish`, never throws, never blocks):

| What failed                                                                             | Result                                                                                                              |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| bullet edit (or unknown id, duplicate id)                                               | keep the reviewed line, `tidyLine`d (`kept++`, reason recorded)                                                     |
| summary                                                                                 | keep the reviewed summary (`"kept"`), or "" with `"none"`                                                           |
| skill item                                                                              | dropped (`skillsDropped++`). If nothing survives, keep the reviewed skills                                          |
| cover letter paragraph (names/numbers outside global + job company/title, or overclaim) | paragraph dropped. Recipient name kept only if it appears in the JD text. Company must equal `job.company` or be "" |
| response null or empty                                                                  | resume = reviewed profile with `tidyLine` applied. Truthful by construction                                         |

Then `removeEntries(removed)` and `pruneBlankEntries`.

**Restore**: the "It's true, keep it" button on a flag writes `value` back via `setField` (or re-adds the line) and dismisses the flag. The user is the source of truth; the button text makes that explicit.

## 4. UX: copy, states, accessibility

The look follows the existing tokens and the mockup: slate surfaces, accent yellow only on the primary action, current step and selected preset; Bricolage only on h1; `animate-rise`/`stagger`; no new colours; amber tint for "needs you" (same classes as the ResumeStep notice). E2E relies on the **bold** strings verbatim.

| Where                                   | Copy                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tailor first screen, under the subtitle | Link **"No resume yet? Build one from your notes"** + `ArrowRight` (react-router `Link to="/build"`)                                                                                                                                                                                                         |
| Notes h1 / sub                          | **"Start from your notes."** / Paste everything: jobs, internships, projects, school, skills, links. Any order, any shape. We only use what you write here, and we ask before filling any gap.                                                                                                               |
| Notes field                             | label **"Your notes"**, rows 14, sans. Hint under 50: "Add at least 50 characters. A few lines about school and one project is enough." Otherwise "{n} characters. Messy is fine." Over 24k: "We read the first 24,000 characters."                                                                          |
| Notes extras                            | ghost **"Insert an outline"** (only while empty); `<details>` "See an example"; privacy "Your notes stay in this browser until you send them to the AI provider you choose."; text button **"Have a resume already? Tailor it instead"**                                                                     |
| Sections h1 / sub                       | **"What should your resume include?"** / Pick the closest fit, then adjust. You can still reorder and hide sections in the editor.                                                                                                                                                                           |
| Preset                                  | fieldset legend "Starting point" (sr-only), radios **Student or new grad / Changing careers / Experienced**; "Custom" text when edited                                                                                                                                                                       |
| Section rows                            | checkbox labelled by the section title; buttons **"Move {Title} up"** / **"Move {Title} down"**; hint line "Volunteering and leadership go under Experience. Awards go under Certifications."                                                                                                                |
| JD disclosure                           | summary **"Aiming at a specific job? (optional)"**; textarea label **"Job posting (optional)"**; hint "Add the posting to get the keyword check and a cover letter. Skip it for a general resume." For 1-29 chars: "Paste the full posting, or clear this box."                                              |
| Key step                                | ProviderStep unchanged; primary **"Read my notes"** (disabled until `keyReady`), pending "Reading your notes...", ghost "Use previous reading" if an extraction exists; toast "Here's what we understood. Check it before we draft."                                                                         |
| No-key card                             | CardTitle **"No AI key?"** / "Build it yourself instead. We start a blank resume with the email, phone and links from your notes, and keep your notes beside the editor." / secondary **"Write it myself"**                                                                                                  |
| Review h1 / sub                         | **"Here's what we understood."** / Fix anything we got wrong. Blank fields stay blank on your resume: we never guess dates, employers or numbers.                                                                                                                                                            |
| Review status                           | live line "{n} things to check" / "Nothing left to check."                                                                                                                                                                                                                                                   |
| Review rows                             | sr-only labels "{Field} for {entry}"; missing placeholder "Add dates" etc.; toggle **"Leave blank"** (aria-pressed); **"Leave out"** per entry; **"Add a line"**; **"Remove line"**; flag button **"It's true, keep it"** and "Got it"                                                                       |
| Keyword block (JD only)                 | h2 "The job asks for these"; same answer/"I have not used {k}" controls as InterviewStep                                                                                                                                                                                                                     |
| Review action                           | primary **"Draft my resume"**, pending "Drafting from your notes..."; when `wizard.resume` exists: note "This replaces the resume in your editor. Download it first to keep it." (also next to "Write it myself")                                                                                            |
| Draft toasts                            | "Drafted {d} lines from your notes." / "Drafted {d} lines. {k} kept in your words because the AI added things your notes don't say." / all kept: "We kept your own wording: the AI's version added things your notes don't say." Plus " Write a summary, or ask AI again." when summary is "none" and wanted |
| Editor, no JD                           | no Cover letter tab; card "Applying somewhere?" + button **"Tailor this resume to a job"**; popover **"Improve this line"**; `<details>` **"Your notes"**                                                                                                                                                    |
| Empty extraction                        | "We couldn't find any jobs, projects or schooling in your notes. Add where you worked or studied and roughly when." + **"Back to notes"**; Draft disabled                                                                                                                                                    |
| Lazy chunk failed                       | "Couldn't load this step. Check your connection and reload." + **"Reload"**                                                                                                                                                                                                                                  |

States: loading is `RunPanel` with a skeleton and a polite StatusLine. Errors use `friendlyError` (auth, rate limit with automatic retry up to 20 s, too_large, invalid_output, network) in a `role="alert"` panel with "Try again". The Suspense fallback is a StatusLine "Loading..." with no layout jump (`min-h`). Returning users keep track, step and notes, and the stepper clamps.

Accessibility: axe on every new step in e2e. Every input has a label (visible or sr-only). Up/down buttons are disabled at the ends and focus stays on the moved row's button, with a StatusLine announcing "{Title} moved to position {n}". Leave blank and preset use native controls. Focus moves to `main` on step change (existing). Flags are part of the entry content (no colour-only meaning: icon + text).

Mobile at 375 px: Review rows stack fields full width, buttons wrap (`flex-wrap`), hit targets at least 36 px, no horizontal overflow (e2e asserts it). Dark mode: `dark:` variants for every surface, matching ResumeStep's amber notice and RunPanel's alert.

## 5. Bundle budget

Entry is 248 KB of 260. Only the following land in the entry: gating and track fields, `stores/build.ts` with the core `types`, `paths` and `presets` modules, StepNav, LazyBoundary, BuildRoute, the door link, the TailorBridge and NotesPanel tweaks, and `plain.ts`. Target **+3 KB, entry 252 KB or less**. Raising the 260 budget is not allowed; move code behind the boundary instead.

- One boundary: `lazy(() => import("@/features/build/BuildSteps.tsx"))`. Vite emits `BuildSteps-[hash].js`. Core `notes`, `verify`, `gaps`, `polish`, `ground`, `contact` are imported only from `features/build/*`, so with `"sideEffects": false` they go into that chunk.
- E adds to `scripts/check-bundle-size.mjs`: `{ name: "build chunk (lazy)", match: /^BuildSteps-.*\.js$/, kb: 30 },` after the react-pdf line.
- Lead verification after `pnpm build`: `grep -l "own notes into resume data" apps/web/dist/assets/*.js` lists only `BuildSteps-*.js`. If it hits `index-*.js`, an entry file imports a lazy-only module: fix the import.

## 6. Tests required

- **C1 (Vitest, keep the core coverage thresholds)**:
  - verify blanks an employer or date absent from notes, keeps "blue bottle" vs "Blue Bottle", rejects "2022 - 2024" from "2 years", accepts "Jun 2024" from notes saying "june '24", blanks a fake email, drops an invented skill.
  - questions: one missing-dates question per entry, none for paths in `blanks`, ids `note-N`, cap 8, vague is optional.
  - `checkPolishedLine` rejects an added number, tool, "led"/"improved" without support, first person, a dropped original number, and a name borrowed from another entry. It accepts a same-facts reword.
  - `vetSkills` drops unsupported items and skipped keywords.
  - `finishPolish`: unknown ids ignored, facts never change (deep-equal role, company, dates, school, degree), all-rejected leads to the reviewed profile, removed entries are gone.
  - `vetCoverLetter` drops a paragraph with an invented metric.
  - every preset parses with `LayoutSchema`, and `presetFor` round-trips.
  - `findContact` finds only literal values; `resumeToPlainText` includes contact and headings.
  - Every `PolishResponseSchema`/`NotesExtractionSchema` parses `{}`.
- **W1**:
  - gating table tests for both tracks and the cross-track denials.
  - an old persisted state without `track` loads as tailor.
  - a legacy `origin: null` resume still opens the tailor editor.
  - `setTrack`, `loadBuiltResume` (layout and origin), `startTailorFrom` clears analysis.
  - build store merge with corrupt data.
  - WizardPage: the door link exists, and the build track renders the lazy step (mock the module with `vi.mock`). Existing WizardPage tests are unchanged.
- **W2 (component tests, `vi.mock("@resume-forge/core")` `completeJson` as in TightenPanel.test)**:
  - Notes hint and outline insert.
  - Sections up/down with focus and the custom preset.
  - JD 1-29 disables Next.
  - Key: "Read my notes" goes to review; "Write it myself" reaches the editor with zero `completeJson` calls.
  - Review: flags render inside their entry, "It's true, keep it" restores, Leave blank lowers the count, and the empty state shows.
  - usePolish: rejected line falls back and the toast counts.
- **W3**:
  - No Cover letter tab with `job: null`; present with a job (existing tests).
  - Bridge calls `startTailorFrom`.
  - "Improve this line" label with no job; existing "Rewrite for this job" tests unchanged.
  - KeywordDialog quotes notes when origin is build.
  - The rewrite prompt picks the improve system with an empty job and contains `reword ONE line`.
- **E (Playwright, `build.spec.ts`)**:
  - `mockLlm` gains `extract` and `polish` routing, checked **before** the existing checks via the two marker sentences. It also gains opts `extraction?: unknown` and `polish?: unknown`, `NOTES_TEXT` (the mockup's messy notes), default fixtures, and `reachBuildEditor(page, { withJob?: boolean })`.
  - The default extraction includes "Self-employed" plus invented dates on the freelance entry and a "Kubernetes" skill. The default polish includes one edit that adds "40%" and one clean edit.
  - Specs:
    1. Door link and `/build` both open Notes; axe on Notes, Sections, Key, Review and Editor.
    2. No-JD happy path: the flag text is on the freelance entry; the company field is empty; after Draft, the toast reads "kept in your words", the preview is visible, no Cover letter tab, "Tailor this resume to a job" is visible, and the bullet whose polish added "40%" keeps the extracted wording in the form.
    3. JD path: ATS panel and Cover letter tab are visible.
    4. "Write it myself": the editor shows with the email prefilled and `calls` is empty.
    5. Tailor bridge lands on the Job step with Resume text filled.
    6. A failed key shows the friendly error, then retry succeeds.
    7. The replace warning shows after `reachEditor`.
    8. At 375 px, Review has no horizontal overflow.
    9. Clear all data removes the notes from storage.
  - Existing specs stay untouched.

## 7. Order and integration

1. **Phase 0 (lead, minutes)**: commit this plan plus the `features/build/BuildSteps.tsx` stub (`export function BuildSteps(_: { step: "notes" | "sections" | "key" | "review" }) { return null; }`). One branch per WP from that commit; worktrees recommended.
2. **Phase 1, all in parallel**: C1, W1, W3, W2, E. C1 and W1 push their public signatures (types plus compiling stubs) as their **first commit**, so W2 and W3 can rebase early. W2/W3 code against section 2 meanwhile.
3. **Merge order**: C1 -> W1 -> W3 -> W2 -> E (each rebased, `pnpm check` green before the next).
4. **Lead verification**:
   - `pnpm check:ci` (typecheck, lint, format, knip, madge, tests with coverage, build, size, including the new budget line).
   - The grep in section 5.
   - `PW_CHANNEL=msedge pnpm e2e` (all specs, old and new).
   - A manual pass in `pnpm dev`: light and dark, 375 px, keyboard only.
   - One real call with a real Groq key on the mockup notes, to tune guard rejection rates. Log `rejected` reasons in the console in dev only; never log notes.

## 8. Risks

| Risk                                                                           | Mitigation                                                                                                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Verifier too strict (UT Austin vs University of Texas, CS vs Computer Science) | alias-aware `indexMatches`; blank + "It's true, keep it"; the prompt says copy as written                                             |
| Extraction mis-assigns a bullet to the wrong role (undetectable by code)       | Review is the only path to Draft with AI; rows are editable, lines removable                                                          |
| Guard rejects most polish, so drafts look raw                                  | the fallback is still truthful and tidied; tune `POLISH_GLUE` and budgets with real notes (lead step 4); the toast is honest about it |
| Token limits on free tiers (long notes plus one polish call)                   | clip at 24k; the client retries 429; `too_large` maps to a friendly error. Later: batch targets in groups of 20                       |
| Persisted `step` from the other track                                          | `current` clamps to `TRACK_STEPS[track]`                                                                                              |
| Bridge overwrites the tailor `resumeText`                                      | intended (single slot); the toast says what happened; a fresh tailor analysis is forced                                               |
| Entry chunk creep                                                              | single lazy boundary, grep check, +3 KB target                                                                                        |
| Parallel agents drift from the contract                                        | the contract is code in this doc; first commits are stubs; rebase before typecheck                                                    |

## 9. Where this plan differs from the design doc (after reading the code)

1. **Build store lives in `stores/build.ts` (entry), not `features/build/store.ts`.** Gating and `useGate` must read notes and extraction without loading the lazy chunk. It costs about 1 KB.
2. **The editor gate in build does not require Review**, so the owner's no-key fallback ("Write it myself") is reachable. That fallback is **in scope for v1**: a blank resume plus literally found contact details, with the notes shown beside the form. No AI involved.
3. **`KeywordDialog` must read the notes**, not `resumeText`/`analysis`. Today it would quote the tailor track's resume as "evidence" for a built resume, which is a truthfulness bug the design missed. Hence `useEditorSource`.
4. **The bridge uses a new `resumeToPlainText` and `startTailorFrom`**, instead of exporting `rewrite.ts`'s private `resumeText`. That function omits email and phone, so re-analysis would lose them. The bridge must also clear the stale tailor analysis, or "Use previous analysis" would apply to another resume.
5. **Tailor `hasGeneration` also requires `origin !== "build"`.** Otherwise the tailor stepper could open a built resume with an unrelated analysis. Legacy state (`origin: null`) behaves exactly as today.
6. **Polish names are checked per entry**, not against all the material, so a tool from a project cannot slide into a barista bullet. The design's global material allowed that.
7. **Unsupported facts can be restored by the user** ("It's true, keep it"), not only retyped. Blank stays the default.
8. **Presets never hide Certifications**: empty sections already do not render, and awards go there.
9. **Replace warning whenever an editor resume exists**, not only from the other track: re-drafting also loses edits to an earlier built resume.
10. **Orchestration in core** (`finishExtraction`, `finishPolish`) instead of web hooks. It is testable under the core coverage thresholds and keeps the hooks thin.
11. **The improve-line prompt keeps the phrase `reword ONE line`** so `mockLlm` routing still works. The new prompts carry their own marker sentences.
12. **Out of v1**: ATS basics checks (D5), PDF upload of notes (D6), custom sections (D1), a GuidePage section.
