---
name: tailor-application
description: Turn a pasted job description into a tailored one-page ATS resume PDF and cover letter PDF, with a keyword coverage report. Use whenever the user pastes a JD or says "apply to <role>".
---

# tailor-application

Inputs: JD text (pasted), `profile/profile.json`. Output: `applications/<company>-<role>/{application.json,resume.pdf,cover_letter.pdf,ats_report.txt}`.

## Steps
1. **Parse JD** → spawn `jd-analyst` (Haiku 5.5). Returns title, company, `must_have[]`, `nice_to_have[]`, seniority, domain phrases, soft signals. Save to `job` in application.json.
2. **Match** against profile (you, inline): classify each must-have as `strong` (production) / `project` / `adjacent` / `gap`.
3. **Compose** → spawn `resume-writer` (Sonnet 5.5) with JD analysis + profile. It selects/reorders real bullets, mirrors JD wording only where true, orders skills by JD relevance, writes the cover letter (3-4 short paragraphs, specific to company).
4. **Build**: `pnpm --filter @resume-forge/cli start applications/<slug>/application.json` (shape: `{job, resume, cover_letter}`, validated by the Zod schemas in packages/core; compiles both PDFs + ATS report). Read the report; iterate until must-have coverage ≥ 90% *of keywords the user can truthfully claim* and resume is 1 page.
5. **Gaps** → if `gap` must-haves remain that matter, spawn `gap-planner` (Opus 5.5): it proposes a 1-3 day real project (dataset, architecture, repo layout, milestones, interview talking points). Ask the user if they want to build it; only after it exists in a repo does it enter `profile.projects` and the resume, labeled "personal project".
6. Report: file paths, coverage %, honest remaining gaps, and 5 likely interview questions on the weakest areas.

## ATS rules baked into the template
Single column, standard headings (Summary, Technical Skills, Experience, Projects, Education), no tables/icons/images, text-extractable, exact JD spellings of tools (e.g. "Apache Spark" and "PySpark"), dates consistent, metrics in bullets, 1 page.

## Never
Invent employers, titles, dates, degrees, certifications, or production claims. Reframe, reorder, and re-word truthfully; bridge gaps with real work.
