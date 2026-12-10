---
name: grill-intake
description: One-time (and incremental) interview that builds the candidate's truth-source profile in profile/profile.json. Use when profile/profile.json is missing or the user says they did new work, changed jobs, or learned a new skill. Relentlessly questions the user, one decision at a time, until nothing is ambiguous.
---

# grill-intake

Goal: produce `profile/profile.json` (gitignored; schema = `examples/profile.example.json`) that is the **only** source of truth for facts. Every resume bullet must trace back to it.

## Method (grill-me style)
- Ask 1-4 questions at a time with AskUserQuestion; never assume. Follow each answer's thread until it's concrete (numbers, tools, scale, your role, outcome).
- Walk the tree in order: identity/links → target roles & markets → work history (per job: team, stack, scale, 3 quantified wins, what you personally owned) → projects (repo links, what's real) → education/certs → skills with honest proficiency (`production | project | familiar | learning`) → visa/location/notice period → tone for cover letters.
- For every number ask "how was that measured?" If the user doesn't know, record it as an estimate (`"approx": true`) or drop it.
- Record gaps explicitly in `profile.gaps` (skills the user lacks but jobs often want). Do not hide them.

## Hard rule
Never write a fake employer, title, date, degree, or claim of production use for something the user has not done. Gap-bridging = real mini-projects (see tailor-application, step 5) labeled as personal projects.
