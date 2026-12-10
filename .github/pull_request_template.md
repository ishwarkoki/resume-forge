## What and why

<!-- What does this change, and why? Link the issue: Closes #123. The PR title should be a Conventional Commit (feat:, fix:, docs:, ...). -->

## How was it tested

<!-- Commands run, tests added, manual steps. Add screenshots for UI changes (fake data only). -->

## Checklist

- [ ] `pnpm check` passes (and `pnpm e2e` for UI, wizard, PDF or CSP changes)
- [ ] Added or updated tests (a bug fix has a regression test)
- [ ] No `any` or `!` assertions; external data is parsed with Zod; shared logic is in `packages/core`
- [ ] No secrets, real resumes or personal data in code, logs, fixtures or screenshots
- [ ] Copy and prompts keep the truthfulness principle (no fabricated experience)
- [ ] No new network destination, or the CSP in `apps/web/public/_headers` and its e2e were updated
- [ ] Docs updated if behaviour or commands changed
- [ ] I understand and can explain every line; substantial AI assistance is disclosed below

## AI assistance

<!-- e.g. "Drafted with Claude Code, reviewed and tested by me." or "None". -->
