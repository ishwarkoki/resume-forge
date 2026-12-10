# Resume Forge

pnpm TypeScript monorepo: `apps/web` (React SPA), `packages/core` (Zod schemas, LLM, LaTeX, ATS), `packages/cli`. See README.md and docs/architecture.md.

- Commands: `pnpm check` (typecheck, lint, format, tests), `pnpm dev`, `pnpm e2e`.
- Node/pnpm on this machine live in `%LOCALAPPDATA%\node-bin`; Tectonic in `%LOCALAPPDATA%\tectonic-bin`.
- Agent workflow (terminal): `.claude/skills/tailor-application` and `grill-intake`; subagents in `.claude/agents` (Haiku parse, Sonnet write, Opus gap planning).
- Truthfulness is non-negotiable: never fabricate employers, dates, degrees or production experience. Bridge gaps with real, labeled personal projects.
- Parse all external data with Zod; no `any`; shared logic goes in `packages/core` with tests.
- `profile/profile.json` and `applications/` are personal and gitignored.
