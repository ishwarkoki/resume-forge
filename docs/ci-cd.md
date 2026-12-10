# CI/CD

> Status: the workflows run on GitHub (`ishwarkoki/resume-forge`). CI, CodeQL and release are green on `main`; production deploy additionally needs the Cloudflare secrets, the `PROD_URL` variable and the `production` environment described below.

## Pipeline

`ci.yml` runs on `pull_request`, `push` to `main` and `merge_group`. Jobs run in parallel.

| Job                 | Runs on | What it does                                                                                               |
| ------------------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `quality`           | all     | oxlint fast pass, ESLint strict type-checked (max-warnings 0), tsc, Prettier check, knip, madge (circular) |
| `test`              | all     | vitest with coverage thresholds (lines/branches/functions/statements 75/65/72/75)                          |
| `build`             | all     | Build, bundle-size budget (`scripts/check-bundle-size.mjs`), uploads `web-dist` artifact                   |
| `e2e`               | all     | Playwright against the built app, including CSP smoke                                                      |
| `audit`             | all     | `pnpm audit --audit-level=high --prod`                                                                     |
| `dependency-review` | PR only | GitHub dependency review                                                                                   |
| `secrets`           | all     | trufflehog secret scan                                                                                     |
| `commitlint`        | PR only | Conventional commit check                                                                                  |
| `ci-gate`           | all     | `if: always`, needs all jobs above. The only required status check                                         |

```
PR / push / merge_group -> [quality | test | build | e2e | audit | dep-review | secrets | commitlint] -> ci-gate
push to main + CI success -> deploy.yml -> production env (approval) -> wrangler deploy -> smoke test -> rollback on failure
```

`deploy.yml` triggers via `workflow_run` after CI succeeded on `main`. It downloads the exact tested `web-dist` artifact (no rebuild), deploys with wrangler to the protected `production` environment, then smoke tests the live URL (200, CSP header, SPA route). On failure it runs `wrangler rollback`.

`codeql.yml` runs CodeQL code scanning separately.

## Run locally

| Command          | Purpose                                            |
| ---------------- | -------------------------------------------------- |
| `pnpm check`     | Typecheck, lint, format, tests                     |
| `pnpm check:ci`  | Closer to what CI runs                             |
| `pnpm lint:fast` | oxlint only                                        |
| `pnpm deadcode`  | knip                                               |
| `pnpm circular`  | madge                                              |
| `pnpm size`      | Bundle-size budget (build first)                   |
| `pnpm e2e`       | Playwright (`PW_CHANNEL=msedge` to use local Edge) |

Husky hooks: `pre-commit` runs lint-staged, `commit-msg` runs commitlint, `pre-push` runs typecheck and tests.

## Oxc decision

- oxlint is adopted as a fast first pass (correctness category, `.oxlintrc.json`).
- ESLint stays authoritative for type-aware rules, because oxlint type-aware linting is still alpha.
- oxfmt is not adopted: it is beta and its output differed from Prettier on 3 files. Revisit when stable.

## Setup checklist (manual, in GitHub)

Nothing here is applied by the repo itself.

- [x] Add a git remote and push; confirm the workflows run.
- [ ] Import `.github/rulesets/main.json` (Settings > Rules > Rulesets > New ruleset > Import a ruleset). It requires a PR with 1 approval, stale review dismissal, conversation resolution, the `ci-gate` check, up-to-date branches, linear history, and blocks force pushes and deletions, with no bypass actors.
- [ ] Create a `production` environment (Settings > Environments) with required reviewers.
- [ ] Add secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (to the `production` environment).
- [ ] Add the repository variable `PROD_URL` (for example `https://resume-forge.<subdomain>.workers.dev`, no trailing slash). The post-deploy smoke test uses it.
- [ ] Enable Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests" so release-please can open its release PR.
- [ ] If using a merge queue, enable it so `merge_group` runs trigger CI.
- [ ] Run a check once so `ci-gate` appears in the status-check picker before enforcing the ruleset.

## Add a check

1. Add the job to `ci.yml`.
2. Add it to `needs` of `ci-gate` (and to its result evaluation). Do not add it as a separate required check.
3. Add a local script in `package.json` so it can be run before pushing.

## Roll back

Automatic: the deploy job runs `wrangler rollback` if the smoke test fails.

Manual: run `wrangler rollback` (or `wrangler versions list` then roll back to a chosen version) with the Cloudflare credentials, or revert the commit on `main` and let the pipeline redeploy.
