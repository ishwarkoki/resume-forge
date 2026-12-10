# Resume Forge

Upload your resume, paste a job description, bring your own AI key. Get a tailored, ATS-friendly resume and cover letter you can edit in the browser and export as PDF or LaTeX.

- **Private by design:** runs entirely in your browser. Your resume and key go only to the AI provider you choose.
- **Cheap to host:** static assets on Cloudflare Workers (free tier). No backend.
- **Truthful:** reframes and prioritizes your real experience; for skill gaps it suggests small real projects to build, never fake jobs.
- **Free keys supported:** Gemini, Groq, OpenRouter; paid: Claude, OpenAI.

## Quick start

```sh
corepack enable
pnpm install
pnpm dev
```

## Repo layout

| Path            | What                                                              |
| --------------- | ----------------------------------------------------------------- |
| `apps/web`      | React 19, Vite, Tailwind SPA (deployed to Cloudflare)             |
| `packages/core` | Zod schemas, LLM clients, prompts, LaTeX export, ATS scoring      |
| `packages/cli`  | Node CLI: `application.json` to `.tex`/PDF (needs tectonic)       |
| `.claude/`      | Skills and subagents for agent-driven workflows (see `CLAUDE.md`) |
| `docs/`         | [Architecture](docs/architecture.md), [CI/CD](docs/ci-cd.md)      |

## Scripts

`pnpm dev` · `pnpm check` · `pnpm test` · `pnpm test:coverage` · `pnpm e2e` · `pnpm build`

## Deploy

Push to `main`: the Deploy workflow runs `wrangler deploy` (set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repo secrets). Manually: `pnpm build && cd apps/web && pnpm exec wrangler deploy`. Any static host also works.

## License

MIT
