# Contributing to Resume Forge

Thanks for helping. Resume Forge turns a resume and a job description into a tailored, ATS-friendly resume and cover letter, entirely in the browser. Bug reports, docs fixes, tests, new templates and new ideas are all welcome, and so are small first contributions.

New to the codebase? Read the [codebase tour](docs/codebase-tour.md) first (also as a [single-page HTML version](docs/codebase-tour.html)). It explains how the pieces fit together and where to look for things.

- [Quick start](#quick-start)
- [The non-negotiables](#the-non-negotiables)
- [Workflow](#workflow)
- [Commits and branches](#commits-and-branches)
- [What CI enforces and why](#what-ci-enforces-and-why)
- [Code style](#code-style)
- [Testing guide](#testing-guide)
- [How to add...](#how-to-add)
- [Pull request checklist](#pull-request-checklist)
- [Review, triage and timelines](#review-triage-and-timelines)
- [Reporting bugs and security issues](#reporting-bugs-and-security-issues)
- [AI-assisted contributions](#ai-assisted-contributions)
- [Code of conduct](#code-of-conduct)
- [Getting help](#getting-help)
- [Releases (for maintainers)](#releases-for-maintainers)

## Quick start

**Prerequisites:** Node 22 or newer (`.nvmrc` pins 22, `engines` requires `>=22`) and pnpm (the version is pinned in `packageManager`; `corepack enable` gives you the right one). You do not need an AI key to work on most of the code, because tests mock the model.

```sh
git clone https://github.com/ishwarkoki/resume-forge.git
cd resume-forge
corepack enable
pnpm install        # also installs the git hooks (husky)
pnpm dev            # web app at the URL Vite prints
```

To use the app for real you need a free key from Groq (the default), Gemini or OpenRouter (see the in-app key guide). The key stays in your browser.

### Commands you will use

| Command                                     | What it does                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                  | Vite dev server for `apps/web`                                                                     |
| `pnpm check`                                | Typecheck, lint (oxlint + ESLint), Prettier check, knip, madge, unit tests. **Run before pushing** |
| `pnpm check:ci`                             | `check`, then tests with coverage thresholds, production build and bundle budget. Closest to CI    |
| `pnpm lint:fast`                            | oxlint only, a few hundred milliseconds. Good for a quick loop                                     |
| `pnpm format`                               | Prettier write (`pnpm format:check` to only check)                                                 |
| `pnpm test`                                 | Vitest once (`pnpm test:watch` to watch, `pnpm test:coverage` for thresholds)                      |
| `pnpm deadcode`                             | knip: unused files, exports and dependencies                                                       |
| `pnpm circular`                             | madge: circular imports                                                                            |
| `pnpm build`                                | Typecheck and production build of the web app                                                      |
| `pnpm size`                                 | Bundle budget. Needs a build first                                                                 |
| `pnpm e2e`                                  | Playwright end-to-end tests (see below)                                                            |
| `pnpm --filter @resume-forge/web storybook` | Browse the UI primitives in Storybook                                                              |

### Running the end-to-end tests

```sh
pnpm --filter @resume-forge/web exec playwright install chromium   # once
pnpm e2e
```

- On a machine that cannot download Playwright browsers, use an installed Edge or Chrome: `PW_CHANNEL=msedge pnpm e2e` (PowerShell: `$env:PW_CHANNEL = "msedge"; pnpm e2e`).
- The Playwright config builds the app and serves it with `vite preview` on **port 4173 with `--strictPort`**. Locally it reuses a server that is already listening on 4173 (`reuseExistingServer`), so a stale preview from earlier will serve an old build. If results look wrong, stop whatever holds 4173 and rerun. Do not run two e2e runs at once: the suite uses one worker and one fixed port, and a build writes to `apps/web/dist` while a preview serves from it.
- Machine-specific quirk: on the maintainer's machine a second Vite instance for the same project can be blocked by a lock. `vite preview` accepts `--bypass-lock` if you hit that. It is not part of the repository setup and most people never see it.
- Failed runs keep traces in `apps/web/test-results` (`pnpm exec playwright show-trace <file>` from `apps/web`).

## The non-negotiables

These come from the product, not taste. A pull request that breaks one will not be merged, however good the code is.

1. **Truthfulness.** Resume Forge must never help someone fabricate experience. Prompts, copy, examples and tests must not invent employers, titles, dates, degrees, certifications or metrics. For skill gaps, the tool proposes real projects the user must build first; those appear in `suggested_projects`, never silently in the resume. Rewrites are fact-checked in code (`checkRewrite`, `checkFieldRewrite` in [`packages/core`](packages/core/src)). If you change a prompt or a rewrite flow, keep that guarantee and add a test.
2. **Privacy: no server, no watermark.** The app is static files. The browser talks directly to the AI provider the user picked. Nothing about a resume, job description or key may be sent anywhere else, logged, put in a URL or added to analytics. Exports are never watermarked or branded. The API key lives in `sessionStorage` unless the user opts in to remember it.
3. **Zod at every boundary.** LLM output, persisted state (localStorage), uploaded JSON and anything else from outside is parsed with a Zod schema. Types come from `z.infer`, never hand-copied. Schemas are lenient (defaults, `.catch`) because models omit fields.
4. **No `any`, no non-null assertions.** ESLint enforces both. Use `unknown` and narrow it.
5. **Shared logic lives in `packages/core`, with tests.** `core` is framework-free (no React, no DOM) so the web app, CLI and tests share one implementation. UI code lives in `apps/web/src/features/*`.
6. **Never commit personal data.** No real resumes, API keys, `profile/profile.json` or `applications/` output. Both paths are gitignored. Use the fake "Ada Lovelace" fixtures for tests and screenshots.
7. **Stay inside the budgets.** Coverage thresholds and the gzip bundle budget are enforced in CI (details below). The PDF engine is lazy-loaded; keep it out of the entry chunk.
8. **AI never writes unchecked.** Any feature where a model writes or rewrites resume text must (a) call the model only with material the user already owns (their resume, profile or an explicitly attested note), (b) pass the output through a fact-preservation guard in `packages/core` (see `checkRewrite`, `checkFieldRewrite`, `checkKeywordDraft`), and (c) show the user a diff they accept or reject, with undo. The guards are heuristics, so (c) is not optional.
9. **Accessibility.** UI changes keep keyboard access, labels and colour contrast. e2e runs axe (WCAG 2 A/AA) on every wizard step.

## Workflow

1. **Find or file an issue.** For anything bigger than a typo or a small fix, comment on an issue (or open one) first so we can agree on the approach before you spend time. Issues labelled `good first issue` are small and well scoped; `help wanted` marks work we would like help with.
2. **Fork** the repo (or create a branch if you have write access) and branch from `main`.
3. **Make the change**, with tests, in small focused commits.
4. **Run `pnpm check`** (and `pnpm e2e` if you touched the wizard, editor, PDF preview, CSP or anything a user clicks).
5. **Open a pull request** against `main`, fill in the template, and link the issue (`Closes #123`).
6. **Respond to review.** Push follow-up commits to the same branch. Do not force-push over a review in progress unless asked.
7. A maintainer merges once CI is green and a review is approved. `main` is protected: pull request required, one approval, all conversations resolved, the `ci-gate` check passing, branch up to date, linear history, no force pushes.

Keep pull requests small. One logical change per PR is much easier to review than a bundle. Unrelated cleanups belong in their own PR.

## Commits and branches

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). This is enforced locally (commitlint in a `commit-msg` hook) and in CI (`commitlint` job checks every commit in the PR), and it drives releases: [release-please](https://github.com/googleapis/release-please) reads commit messages on `main` to choose the next version and write `CHANGELOG.md`.

```
<type>(<optional scope>): <short imperative summary>

<optional body: why, not what>

<optional footer: Closes #123, BREAKING CHANGE: ...>
```

| Type                                                        | Use for                   | Release effect                  |
| ----------------------------------------------------------- | ------------------------- | ------------------------------- |
| `feat`                                                      | A user-visible capability | Minor bump, listed in changelog |
| `fix`                                                       | A bug fix                 | Patch bump, listed in changelog |
| `perf`                                                      | A performance improvement | Listed in changelog             |
| `docs`, `test`, `refactor`, `style`, `build`, `ci`, `chore` | Everything else           | No release by themselves        |
| `revert`                                                    | Reverting a commit        | Listed in changelog             |
| Any type with `!` (`feat!:`) or a `BREAKING CHANGE:` footer | An incompatible change    | Major bump                      |

Good examples:

```
feat(pdf): add a Compact template
fix(rewrite): keep percentages when a bullet is reworded
docs: explain PW_CHANNEL in CONTRIBUTING
test(core): cover the no-JSON-in-reply case in completeJson
chore(deps): bump vite to 8.4.2
feat(llm)!: drop the legacy `model` alias from LlmConfig
```

Rules from `@commitlint/config-conventional`: the type is lower-case and from the list above, the subject is not empty, does not end with a full stop, and the whole header stays within 100 characters.

**Branch names** are free-form, but `type/short-description` reads well: `fix/pdf-hyphenation`, `feat/accent-picker`, `docs/contributing`.

**Merging.** `main` requires linear history, so pull requests are squash- or rebase-merged. Write the PR title as a Conventional Commit too, because it often becomes the commit on `main` and so the changelog line.

Dependabot opens grouped dependency PRs with a `chore(deps)` or `chore(ci)` prefix. TypeScript major versions are held back on purpose.

### Local git hooks

Installed by `pnpm install` (the `prepare` script runs husky):

| Hook         | Runs                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `pre-commit` | `lint-staged`: ESLint `--fix` and Prettier on staged code, Prettier on staged json/md/yml/css/html |
| `commit-msg` | `commitlint` on your message                                                                       |
| `pre-push`   | `pnpm typecheck && pnpm test`                                                                      |

Please do not bypass them with `--no-verify`. CI runs the same checks, so skipping a hook only moves the failure to the pull request.

## What CI enforces and why

Defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml); more in [docs/ci-cd.md](docs/ci-cd.md). All jobs run in parallel on pull requests, pushes to `main` and merge-queue runs. The only required status check is **`ci-gate`**, which fails if any other job failed or was cancelled.

| Job (`ci-gate` needs all) | What it runs                                                                                                                | Why                                                                                               | Run locally                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `quality`                 | oxlint (zero warnings), ESLint strict type-checked (zero warnings), `tsc`, Prettier check, knip (dead code), madge (cycles) | One style, real type safety, no dead code, no import cycles that make the module graph fragile    | `pnpm check`                           |
| `test`                    | Vitest with coverage thresholds: statements 75, branches 65, functions 72, lines 75                                         | Stops coverage quietly eroding                                                                    | `pnpm test:coverage`                   |
| `build`                   | `pnpm build`, then the gzip bundle budget, then uploads `web-dist`                                                          | Keeps first load fast: entry chunk 260 KB, lazy react-pdf chunk 500 KB, all JS 1000 KB, CSS 30 KB | `pnpm build && pnpm size`              |
| `e2e`                     | Playwright against the built app: wizard happy path, axe accessibility, click-to-edit, CSP smoke test                       | Proves the real app works in a real browser, including under the production CSP                   | `pnpm e2e`                             |
| `audit`                   | `pnpm audit --audit-level=high --prod`                                                                                      | No known high-severity vulnerabilities in shipped dependencies                                    | `pnpm audit --audit-level=high --prod` |
| `dependency-review`       | GitHub dependency review (PRs only), fails on high severity                                                                 | Catches a risky dependency before it lands                                                        | n/a                                    |
| `secrets`                 | trufflehog scan of git history for verified secrets                                                                         | A leaked key is the worst outcome for a bring-your-own-key tool                                   | n/a                                    |
| `commitlint`              | Conventional Commits on every commit in the PR (PRs only)                                                                   | Drives release-please versions and the changelog                                                  | `pnpm exec commitlint --from main`     |
| `ci-gate`                 | Aggregates the results above                                                                                                | A single required check that cannot be skipped by accident                                        | n/a                                    |

`pnpm check:ci` approximates `quality`, `test`, and `build`. `e2e` is separate (`pnpm e2e`).

After CI passes on `main`, [`deploy.yml`](.github/workflows/deploy.yml) deploys the exact tested artifact to Cloudflare, smoke-tests it, and rolls back on failure. [`codeql.yml`](.github/workflows/codeql.yml) runs code scanning separately.

If a check fails and you do not understand why, paste the failing log in the PR and ask. That is a normal thing to do.

## Code style

- **Prettier is authoritative** for formatting (100 columns, double quotes, semicolons, trailing commas, `.editorconfig`: 2 spaces, LF). Run `pnpm format`; do not hand-argue formatting. (oxfmt is installed but not adopted.)
- **ESLint** is `typescript-eslint` `strictTypeChecked` + `stylisticTypeChecked`, with `--max-warnings 0`. Notable rules: `consistent-type-imports`, `no-non-null-assertion`, `no-console` (only `warn` and `error`; the CLI is exempt), React hooks rules and `jsx-a11y` in the web app.
- **oxlint** is a fast first pass (correctness category, see `.oxlintrc.json`). ESLint stays authoritative for type-aware rules.
- **TypeScript:** strict, ESM, relative imports include the `.ts`/`.tsx` extension, `@/` aliases `apps/web/src`. Infer types from Zod schemas. Prefer small pure functions in `core` that are easy to test.
- **React:** function components, feature folders under `apps/web/src/features/<feature>/`, shared primitives in `components/ui` (Radix + class-variance-authority + Tailwind v4). Global state is small Zustand stores in `src/stores`.
- **Comments:** explain why, not what. Keep them accurate when you change the code.
- **Copy and docs:** plain, direct language. No marketing filler, and no emojis in code or docs.

Design language for UI work is "Linear x syntax.fm": quiet neutrals, a single signal-yellow accent, tight type. Reuse the tokens in `apps/web/src/styles/index.css` rather than adding ad-hoc colours.

## Testing guide

Test the logic where it lives. Prefer many small unit tests over a few big ones.

| What you changed                                                        | Where the test goes                                 | Style                                                 |
| ----------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| Schemas, layout helpers, ATS, tighten/rewrite checks, LaTeX, LLM client | `packages/core/src/**/*.test.ts` (next to the file) | Pure unit tests, no DOM                               |
| PDF rendering, themes, text simplification, click resolution            | `apps/web/src/features/pdf/*.test.ts`               | Real renders (`render.test.ts`) and pure helpers      |
| Zustand stores, gating, persistence                                     | `apps/web/src/stores/*.test.ts`                     | Drive the store directly, assert on state             |
| Components and forms                                                    | `apps/web/src/**/*.test.tsx`                        | Testing Library + user-event, query by role and label |
| A whole user journey, CSP, accessibility                                | `apps/web/e2e/*.spec.ts`                            | Playwright with the LLM mocked                        |

Conventions:

- **Never call a real AI provider in a test.** In `core`, inject `fetch` through `LlmConfig.fetch` and return canned `Response`s (see `llm/client.test.ts`). In the web app, mock at the `fetch` or hook boundary. In e2e, use `mockLlm(page)` from `apps/web/e2e/helpers.ts`, which answers analyze, generate and rewrite requests and aborts requests to the other providers.
- **Use fake people.** The fixtures are "Ada Lovelace" data in `apps/web/src/test/fixtures.ts` and `e2e/helpers.ts`. Never paste a real resume.
- **Test the failure path**, not just the happy one: malformed model output, a rejected key, a rewrite that drops a number.
- **Query by role and label**, not by CSS class or test id. If you cannot, the control probably has an accessibility problem.
- **E2E patterns:** start from `reachEditor(page)` to get to the editor quickly; call `expectNoA11yViolations(page)` after a new screen renders (it waits for entry animations and runs axe with WCAG 2 A/AA tags); keep tests independent, since the suite runs on one worker.
- **A bug fix starts with a failing test** that reproduces it.
- **Do not lower thresholds** or add `skip`. If a test is flaky, fix the cause (usually an un-awaited animation or request).

## How to add...

Each recipe lists the files to touch. TypeScript's exhaustive `Record<Id, ...>` types and `switch` statements will point you at anything missed, and `pnpm check` is the final judge. Details of each module are in the [codebase tour](docs/codebase-tour.md).

### A resume template

1. [`packages/core/src/schema/layout.ts`](packages/core/src/schema/layout.ts): add the id to `TEMPLATE_IDS` and an entry (name, blurb, `columns`) to `TEMPLATES`.
2. [`apps/web/src/features/pdf/theme.ts`](apps/web/src/features/pdf/theme.ts): add a `Theme` to `THEMES` (fonts, sizes, colours, padding). The `Record<TemplateId, Theme>` type will not compile until you do. Built-in PDF fonts only (Times, Helvetica), see [WinAnsi note](docs/codebase-tour.md#key-design-decisions-and-gotchas).
3. [`apps/web/src/features/pdf/TemplatePicker.tsx`](apps/web/src/features/pdf/TemplatePicker.tsx): give it a thumbnail wireframe.
4. If it needs a structurally new layout (not just a different theme), extend `documents.tsx`.
5. Tests: `render.test.ts` loops over `TEMPLATE_IDS`, so your template is rendered automatically; add to `theme.test.ts` if it has special fitting behaviour. Add your template to the list in `e2e/click-to-edit.spec.ts`, which proves click-to-jump works on its layout, and run it.
6. Remember the LaTeX export (`tex.ts`) has one design for all templates; only section order and visibility carry over.

### An accent colour

Add an entry to `ACCENTS` in [`layout.ts`](packages/core/src/schema/layout.ts). It must reach 4.5:1 contrast on white; a test in `layout.test.ts` enforces that. The colour picker renders the list automatically.

### Or fix a keyword alias

Keyword matching lives in [`packages/core/src/keywords/`](packages/core/src/keywords/). If a job keyword is not recognised although the resume clearly has it (for example `k8s` vs `Kubernetes`):

1. Add the terms to a group in `ALIAS_GROUPS` in [`aliases.ts`](packages/core/src/keywords/aliases.ts). Only true equivalents belong in a group (an abbreviation, vendor prefix or respelling). Related skills do not: Docker is not evidence of Kubernetes. Leave out terms that are ordinary words (`go`).
2. Add a test case in `match.test.ts` that shows the alias matches, and one that shows a near miss does not.
3. For wrong matches rather than missed ones, look at tokenising and stemming in [`match.ts`](packages/core/src/keywords/match.ts) instead, and add the failing phrase to its tests first.
4. If you want the keyword grouped in one interview question (cloud platforms, orchestrators), see `KEYWORD_CATEGORIES`.

### A resume section

Larger than it looks. Start from `SECTION_IDS` and `SECTION_TITLES` in `layout.ts`, then follow the type errors: the Zod `ResumeSchema` field, `sectionHasContent` and `pruneBlankEntries`, `documents.tsx` (and `SIDE_SECTIONS` for two-column), `tex.ts`, the `ResumeForm` card, `buildFieldIndex` in `rewrite/fields.ts` (so click-to-edit works), `SECTION_PREFIXES` in `stores/focus.ts`, `resumeText` in `ats/score.ts`, and the prompts' `RESUME_SHAPE`. Persisted drafts must still parse: new fields need defaults.

### An LLM provider

1. [`packages/core/src/llm/providers.ts`](packages/core/src/llm/providers.ts): add the id to `ProviderIdSchema` and an entry in `PROVIDERS` (label, default model that the provider's docs show as current, `free`, key URL, limits text). An empty Model field always resolves to that default through `resolveModel`.
2. [`packages/core/src/llm/client.ts`](packages/core/src/llm/client.ts): if the API is OpenAI-compatible, add its chat-completions URL to `OPENAI_COMPAT`. Otherwise add a `case` in `completeText` with its auth header and response shape.
3. **CSP:** add its API origin to `connect-src` in [`apps/web/public/_headers`](apps/web/public/_headers). Without this the browser blocks the call in production, and the CSP e2e test will catch it.
4. [`apps/web/e2e/helpers.ts`](apps/web/e2e/helpers.ts): add the origin to the list of aborted providers in `mockLlm` (the mock answers the default provider, Groq).
5. [`GuidePage.tsx`](apps/web/src/features/guide/components/GuidePage.tsx): add a key-guide entry. The provider dropdown reads `PROVIDER_LIST` automatically.
6. Tests in `llm/client.test.ts` using an injected `fetch`; update the provider lists in the README and docs.

Remember: the key goes in a header (never the URL), and a new provider must be one the browser can call directly (CORS).

### A prompt

Prompts live in [`packages/core/src/prompts/prompts.ts`](packages/core/src/prompts/prompts.ts) (analyze, generate and the freedom levels), `rewrite/rewrite.ts` (single-line rewrite), `tighten/tighten.ts` (shorten to fit), `keywords/draft.ts` (draft a keyword bullet), with the user-message builders in `apps/web/src/features/interview/prompts.ts`. When editing:

- Keep the truthfulness rules. Any new instruction must not widen what the model may invent.
- Keep the JSON shape in sync with the Zod schema that parses the reply, and ask for "ONLY JSON".
- The e2e mock tells requests apart by phrases in the system prompt ("resume strategist", "reword ONE line", "ONE resume bullet"). If you reword those, update `helpers.ts`. `mockLlm` options `rewriteText`, `draftText` and `withEvidence` set what the mocked model returns; `reachInterview` and `reachEditor` get you to those steps.
- Add or update a test that checks the validator (for example `checkFieldRewrite`) rejects an added number or tool. Prompt text alone is not a guarantee; code is.

### An end-to-end test

Add `apps/web/e2e/<topic>.spec.ts`, import `mockLlm`, `reachEditor` and `expectNoA11yViolations` from `./helpers.ts`, call `mockLlm(page)` before `page.goto`, and drive the UI by role and label. Keep it deterministic: no real network, no fixed sleeps, wait on visible state. Run it with `pnpm e2e` (or `pnpm --filter @resume-forge/web exec playwright test e2e/<file>`).

### A core function or Zod schema

Put it in the right folder under `packages/core/src`, export it from `index.ts` (knip fails on unused exports, so export only what is consumed), and add the test beside it. Use `.catch`/defaults when parsing persisted or model data so old drafts and sloppy replies do not crash the app.

## Pull request checklist

The pull request template repeats this. Before you ask for review:

- [ ] `pnpm check` passes (and `pnpm e2e` for UI, wizard, PDF or CSP changes)
- [ ] The change is focused, and the PR title is a Conventional Commit
- [ ] Tests added or updated; a bug fix has a regression test
- [ ] No `any`, no `!` assertions, external data parsed with Zod
- [ ] Shared logic is in `packages/core`, not duplicated in the UI
- [ ] No secrets, real resumes or personal data in code, fixtures, logs or screenshots
- [ ] Copy and prompts keep the truthfulness principle (no fabricated experience)
- [ ] No new network destinations; if one is needed, the CSP and its e2e were updated and the reason is in the PR
- [ ] Docs updated (README, docs, this file) if behaviour or commands changed
- [ ] Screenshots or a short recording for visible UI changes (use fake data)
- [ ] You can explain every line, including any that an AI tool wrote

## Review, triage and timelines

This is a volunteer-run project, so please be patient. These are targets, not promises.

- **Triage:** a maintainer looks at new issues and PRs within about a week and applies labels (`bug`, `enhancement`, `good first issue`, `help wanted`, `needs info`, `question`).
- **First review:** usually within a week of a green CI run. Ping once after two weeks if nothing has happened.
- **What reviewers look at:** does it solve a real problem, is it truthful and private, is it tested, is it simple, does it fit the existing structure, and does it stay within budgets and accessibility expectations.
- **Feedback** is about the code, never the person. Reviewers mark optional suggestions with `nit:`. Everything else should be resolved or discussed before merge (conversation resolution is required).
- **Stale PRs:** if the author goes quiet for a month after review, we may close the PR (it can be reopened) or ask permission to finish it.
- **Not every PR is accepted.** A rejection is about fit with the project's scope and principles, not about you. We will explain why.

## Reporting bugs and security issues

**Bugs and ideas:** open a GitHub issue using the templates. For a bug include: what you did, what you expected, what happened, browser and OS, and the AI provider. Attach a screenshot or the exported `.json` only if you have removed all personal data. Never paste your API key or your real resume.

**Security issues: do not open a public issue.** Follow [SECURITY.md](SECURITY.md), which uses GitHub's private vulnerability reporting.

## AI-assisted contributions

Using AI tools (Claude, Copilot, ChatGPT and so on) to write code, tests or docs is fine. The rules are the same as for any contribution:

- **You are responsible for what you submit.** Read it, run it, understand it, and be ready to explain and change it in review. "The AI wrote it" is not an answer to a review comment.
- **Disclose substantial AI generation** in the PR description (a short line is enough, for example "drafted with Claude Code, reviewed and tested by me"). Minor autocomplete does not need a note. Do not add AI attribution trailers to commits unless you want them there.
- **No unreviewed bulk output.** Large, generic or untested AI-generated pull requests, issues or comments will be closed without detailed review. Fewer, careful changes beat many shallow ones.
- **Truthfulness applies doubly.** Do not use a model to invent test data that looks like real people, or to write prompts or copy that encourage making things up. Never paste real resumes, personal data or keys into an AI tool on this project's behalf.
- **Licence and provenance.** Only submit code you have the right to contribute under the MIT licence. Do not paste code from incompatible sources.
- The repository also contains agent skills and subagents for terminal workflows in `.claude/` (see [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md)). Changes to them follow the same review rules, and they must keep the truthfulness rules.

## Code of conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md) (Contributor Covenant 2.1). Be kind, assume good faith, and help newcomers.

## Getting help

- Start with the [codebase tour](docs/codebase-tour.md), [architecture](docs/architecture.md) and [CI/CD notes](docs/ci-cd.md).
- Stuck on setup or a failing check? Open an issue with the `question` label or comment on the issue you are working on, and include the command and its output.
- Not sure whether an idea fits? Open an issue describing the problem before writing code.

There is no required contributor licence agreement or DCO sign-off. By submitting a contribution you agree that it is licensed under the project's [MIT licence](LICENSE).

## Releases (for maintainers)

1. Merge pull requests with Conventional Commit titles into `main`.
2. On every push to `main`, [`release.yml`](.github/workflows/release.yml) runs release-please. It opens or updates a **release pull request** that bumps the version (`.release-please-manifest.json`, `package.json`) and edits `CHANGELOG.md` from the commits since the last release.
3. Review that PR like any other. Merging it creates the git tag and GitHub release.
4. [`deploy.yml`](.github/workflows/deploy.yml) runs after CI succeeds on `main`. It downloads the exact `web-dist` artifact CI built, waits for approval on the protected `production` environment, deploys with wrangler, smoke-tests the live URL (status, CSP header, SPA route) and rolls back with `wrangler rollback` if that fails.
5. To roll back by hand, run `wrangler rollback` with the Cloudflare credentials, or revert the commit on `main` and let the pipeline redeploy.

One-time repository setup (rulesets, the `production` environment, Cloudflare secrets, merge queue) is listed in [docs/ci-cd.md](docs/ci-cd.md#setup-checklist-manual-in-github). The branch protection rules are in [`.github/rulesets/main.json`](.github/rulesets/main.json).
