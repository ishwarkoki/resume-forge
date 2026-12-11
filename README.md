<p align="center">
  <img src="docs/images/hero.svg" alt="Resume Forge: tailor your resume to the job, truthfully and privately" width="100%">
</p>

<p align="center">
  <a href="https://github.com/ishwarkoki/resume-forge/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ishwarkoki/resume-forge/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-ffd60a.svg"></a>
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs%20in-your%20browser-08090a.svg">
  <img alt="No watermark" src="https://img.shields.io/badge/exports-no%20watermark-08090a.svg">
</p>

**Resume Forge turns your existing resume and one job posting into a tailored, ATS-friendly resume and cover letter.** You bring your own AI key, everything runs in your browser, and the AI is not allowed to invent experience you do not have.

Paste or upload your resume, paste the job, answer a few honest questions, then edit the result against a live preview and export a PDF, LaTeX source or JSON. No account, no server, no watermark.

**No resume yet?** Paste your messy notes instead and Resume Forge [builds a first resume from them](#build-a-resume-from-your-notes), with the same rule: nothing is added that your notes do not say.

**Try it now: [resumeforge.ishwarkokkili.com](https://resumeforge.ishwarkokkili.com)**

## Contents

- [Why Resume Forge](#why-resume-forge)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Build a resume from your notes](#build-a-resume-from-your-notes)
- [Walkthrough](#walkthrough)
- [Tips for best results](#tips-for-best-results)
- [Templates](#templates)
- [Click and keyboard shortcuts](#click-and-keyboard-shortcuts)
- [Privacy and truthfulness](#privacy-and-truthfulness)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [Command line](#command-line)
- [Tech stack and project layout](#tech-stack-and-project-layout)
- [Contributing](#contributing)

## Why Resume Forge

|               | Typical online resume builder                    | Generic chatbot                         | **Resume Forge**                                                                    |
| ------------- | ------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------------------- |
| Truthfulness  | You type everything yourself                     | Happily invents plausible experience    | Prompts forbid inventing employers, titles, dates, degrees or metrics               |
| Skill gaps    | Ignored                                          | Papered over                            | Flagged, then bridged with small real projects you build and label as personal      |
| Your data     | Stored on their servers, often behind an account | Stored by the chat service              | Stays in your browser. Only your chosen AI provider sees the text it is asked about |
| Export        | PDF behind a paywall or with a watermark         | Copy and paste, then format it yourself | PDF, LaTeX and JSON, free, **never watermarked**                                    |
| ATS awareness | Rarely                                           | Guesses                                 | Keyword coverage scored against the posting, with the missing words listed          |
| Editing       | Form fields                                      | Re-prompt and hope                      | Live preview: click a line to jump to its field, double-click to rewrite it         |
| Cost          | Subscription                                     | Subscription                            | Free app. You pay your AI provider directly, and free tiers work                    |

## Quick start

**Use it.** Open **[resumeforge.ishwarkokkili.com](https://resumeforge.ishwarkokkili.com)**. Resume Forge is a static web app, so there is nothing to sign up for. You need a modern browser and an API key from one of Groq (recommended, free, the default), Google Gemini, OpenRouter (all have free tiers), Anthropic Claude or OpenAI. The app has a built-in key guide for each.

**Run it locally** (Node 22 or newer):

```sh
corepack enable
pnpm install
pnpm dev
```

Open the address Vite prints (usually http://localhost:5173) and follow the six steps below, or [start from your notes](#build-a-resume-from-your-notes) if you have no resume yet. To host your own copy see [docs/ci-cd.md](docs/ci-cd.md); any static host works.

## How it works

<p align="center">
  <img src="docs/images/how-it-works.svg" alt="Six steps: resume, job, AI key, analyse, interview, edit and export" width="100%">
</p>

1. **Resume.** Upload a PDF or paste text. Scanned PDFs fall back to in-browser OCR.
2. **Job.** Paste the full posting.
3. **AI key.** Pick a provider and paste a key. It is held for this tab only unless you opt in to remembering it.
4. **Analyse.** The model extracts must-have and nice-to-have keywords and compares them with your resume.
5. **Interview.** It asks about every keyword your resume does not yet show, in at most eight grouped questions. Your answers, and the evidence already in your resume, are the only facts it may use.
6. **Edit and export.** Fine-tune in the editor against a live preview, then download.

Starting without a resume? The first screen has a **No resume yet? Build one from your notes** link, which swaps steps 1 to 5 for Notes, Sections, AI key and Review, then lands in the same editor. See [Build a resume from your notes](#build-a-resume-from-your-notes).

## Build a resume from your notes

No resume to start from? On the first screen, choose **No resume yet? Build one from your notes** (or open `/build`). You paste what you remember, the AI turns it into resume lines, and you check every fact before anything is drafted. It takes four screens (Notes, Sections, AI key, Review) and ends in the same editor as the tailor flow.

### 1. Open the door

![The first screen with the "No resume yet?" link](docs/images/screens/build-1-door.png)

1. The link sits under the heading of the normal first screen.
2. Already have a resume? Ignore the link and paste it here, as in [step 1](#1-add-your-resume) of the main walkthrough.

### 2. Paste your notes

![Notes step with an outline inserted](docs/images/screens/build-2-notes.png)

1. Paste anything, in any order: jobs, internships, projects, school, skills, links. Typos, lowercase and half sentences are fine. **Insert an outline** (shown while the box is empty) adds a few headings to fill in, and **See an example** shows what a good note looks like. You need about 50 characters to continue; only the first 24,000 are read.
2. The privacy line says it plainly: your notes never leave your browser except to the AI provider you choose.
3. Changed your mind? **Have a resume already? Tailor it instead** switches back to the tailor flow.

Notes can be this rough:

```text
priya raman, priya.raman@example.com, 555-0142, manchester uk
data engineer at northwind analytics, manchester, 2021-2025. built etl pipelines in python and sql, 2m rows daily
did some freelance dashboards for local shops
bsc computer science eastbridge university 2014-2017
skills: python, sql, dbt, aws
```

Put in the numbers and dates you remember. The app never invents them, so a line you leave vague stays vague.

### 3. Choose the sections

![Sections step: starting points, section list and optional job posting](docs/images/screens/build-3-sections.png)

1. Pick the closest starting point. **Student or new grad** puts Education and Projects first and hides the Summary. **Changing careers** leads with Summary and Skills, then Projects. **Experienced** leads with Summary and Experience and hides Projects.
2. Then adjust: untick a section to hide it, use the arrows to reorder. Once you change a preset the tag reads **Custom**. You can still reorder and hide sections in the editor later. Volunteering and leadership go under Experience, awards under Certifications.
3. **Aiming at a specific job? (optional)** takes a job posting. Add it for the [keyword check and a cover letter](#with-or-without-a-job-posting); leave it out for a general resume.

### 4. Add your AI key, or skip the AI

![AI key step with Read my notes and Write it myself](docs/images/screens/build-4-key.png)

1. Choose a provider and paste a key, exactly as in [step 3](#3-bring-your-own-ai-key) of the main walkthrough.
2. **Read my notes** sends your notes (and the job posting, if any) to your provider and nothing else.
3. No AI key? **Write it myself** opens the editor with a blank resume. Only the email, phone and links that appear in your notes are filled in, and your notes stay beside the form so you can copy from them. No AI call is made.

### 5. Review what the AI understood

![Review step with truth flags and the jump list](docs/images/screens/build-5-review.png)

Before any drafting, the app shows the facts it read from your notes, in editable fields.

1. A count of things to check, and a checklist of links that jump to each entry that still has something open.
2. Anything the notes do not support is **left blank and flagged**: "We couldn't find 'Self-employed' in your notes, so we left it blank." The same goes for a skill, such as "We removed Kubernetes because your notes don't mention it." Empty fact fields (a missing date, say) are highlighted so you can fill them or choose **Leave blank**.
3. For each flag you decide. **It's true, keep it** puts the value back, because you know better than the notes. **Keep it blank** (or **Leave it out**) drops it.

Below the entries you may see a few short questions about missing or thin details. With a job posting there is also a list of the posting's keywords you can answer honestly or skip. When you are happy, **Draft my resume** polishes the lines and opens the editor.

**What the AI is and is not allowed to do.** It only rewords. Every employer, title, school, date, degree and number has to come from your notes, and the app checks the result: a reworded line that adds a number, a name or a date your notes do not contain is thrown away and your own wording is kept, with a toast telling you. Employers and dates are never rewritten by the model at all.

### 6. Edit, tailor, export

![The editor for a resume built without a job](docs/images/screens/build-6-editor.png)

This is the same editor as the [main walkthrough](#5-edit-with-a-live-preview), with a few differences when there is no job posting:

1. **Applying somewhere?** Press **Tailor this resume to a job** to continue into the tailor flow with this resume as the starting point. Paste the job, add a key, and you get the interview, keyword check and cover letter from there. If you typed a posting on the Sections step it is carried over.
2. **Your notes** stay beside the form, so you can check wording against what you actually wrote.
3. Double-click a line in the preview and the popover offers **Improve this line** instead of "Rewrite for this job", because there is no job to aim at. A rewrite that changes a number, name or date is still discarded.

There is no ATS panel and no Cover letter tab until a job is involved.

#### With or without a job posting

|                  | No job posting                                                 | With a job posting                                                   |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------------------------------- |
| Editor           | Tailor bridge and your notes panel                             | ATS keyword panel, honest gaps and project ideas                     |
| Cover letter     | None                                                           | A Cover letter tab, drafted from your notes                          |
| Review           | Facts only                                                     | Facts, plus a short list of the posting's keywords to answer or skip |
| After the editor | **Tailor this resume to a job** continues into the tailor flow | Already tailored                                                     |

#### One resume at a time

The editor holds one resume. If one is already there, the app warns you before you replace it ("This replaces the resume in your editor. Download it first to keep it.") next to **Write it myself** on the AI key step and again on Review. Export it first with **Download PDF** or `.json`.

## Walkthrough

Every screenshot below is the real app with a made-up person and a mocked AI reply. The numbered yellow badges match the lists under each image.

### 1. Add your resume

![Step 1: add your resume](docs/images/screens/step-1-resume.png)

1. Drop a PDF here, or use the button to choose one. Text is extracted in your browser. No resume to upload? The **No resume yet? Build one from your notes** link under the heading [starts from notes instead](#build-a-resume-from-your-notes).
2. Or paste plain text. This box is exactly what the AI will read, so fix anything that came out garbled.
3. **Next** moves on once there is enough text to work with.
4. The progress bar doubles as navigation. Completed steps are clickable, later ones unlock as you go.

### 2. Paste the job

![Step 2: paste the job posting](docs/images/screens/step-2-job.png)

1. Paste the whole posting, not a summary. Requirements, tools and the company name all feed the keyword list.
2. **Next** continues to the key.

### 3. Bring your own AI key

![Step 3: choose a provider and paste a key](docs/images/screens/step-3-provider.png)

1. Choose a provider. Free-tier ones are labelled, and a link takes you to where the key is issued.
2. Paste the key. It is masked, and kept for this browser tab only.
3. Tick **Remember** only on a computer you own. It stores the key in `localStorage`.
4. **Analyze** sends your resume and the job text to the provider you picked, and nowhere else.

### 4. Answer the interview

![Step 4: the interview](docs/images/screens/interview.png)

1. Progress. "N keywords left" counts every requirement your resume does not yet show, and how many you have answered or skipped.
2. Questions are grouped (at most 8), so related keywords such as cloud platforms share one question. Say where and what you did, in a sentence or two.
3. **I have not used X** marks an honest gap. It turns into "X: marked as a gap (undo)", and you can change your mind.
4. Choose how much freedom the rewrite gets.
5. **Generate documents** builds the resume and cover letter.

Answer in your own words and be honest. Then choose how much freedom the rewrite gets:

| Mode        | What it may do                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| **Strict**  | Restate what your resume and answers already say, reordered and reworded with the job's vocabulary.  |
| **Reframe** | Re-angle real work toward the role and surface skills your answers confirm. Nothing new is added.    |
| **Bridge**  | Like Reframe, plus small project ideas for your gaps. Ideas stay separate until you have built them. |

### 5. Edit with a live preview

![The editor with annotated controls](docs/images/screens/editor.png)

1. Switch between the **Resume** and the **Cover letter**.
2. Export bar: **Download PDF**, `.tex` or `.json`.
3. Pick a template and an accent colour.
4. The preview is the PDF you will download, drawn from the same document. What you see is what you get.
5. The ATS keyword panel. See [step 7](#7-check-ats-keyword-coverage).

![Template and colour pickers, with the preview updating](docs/images/screens/template-colour.png)

1. Four templates. See [Templates](#templates).
2. Seven accent colours, or the template's own.
3. The preview redraws as soon as you click.
4. The ATS panel recalculates with every edit.

### 6. Click the preview to edit

![Clicking a line in the preview jumps to its field](docs/images/screens/click-to-edit.png)

1. Click any line of the preview.
2. The matching field opens on the left with that exact line selected. Facts such as dates, employers and schools only navigate.

Double-click a wording line (a bullet or the summary) to rewrite it with AI:

![Rewrite popover: ask](docs/images/screens/ai-rewrite-ask.png)

1. Double-click a line.
2. Optionally steer it: "stress teamwork", "shorter".
3. **Rewrite for this job** asks your provider for one reworded line.

![Rewrite popover: review the diff](docs/images/screens/ai-rewrite-diff.png)

1. A word-level diff shows exactly what changed. Nothing is applied until you accept.
2. **Accept**, **Reject** or **Try again**. A rewrite that changes a number, name or date is discarded to protect your facts.

### 7. Check ATS keyword coverage

![ATS keyword coverage panel](docs/images/screens/ats-panel.png)

1. The weighted coverage score.
2. A summary line: how many keywords are covered, and how many you marked as honest gaps.
3. Green pills are in your resume. **Red pills are buttons**: click one to open the keyword dialog.
4. **Fix all remaining (N)** walks you through every red keyword, one dialog after another.

Required keywords count three times as much as nice-to-haves.

<p align="center">
  <img src="docs/images/ats-coverage.svg" alt="How the ATS keyword coverage score is calculated: must-haves count 3 points, nice-to-haves 1, whole-word match" width="100%">
</p>

Treat red as a prompt, not an instruction. If you really did the thing, add the words. If you did not, say so. An honest gap is fine; a claim you cannot discuss in an interview is not.

#### The keyword dialog

![Keyword dialog with evidence, Add my input and Let AI draft from my resume](docs/images/screens/keyword-dialog.png)

1. What the job post says about the keyword.
2. Evidence: lines quoted from your own resume (and the text you pasted) that already mention it or sit next to it. If there is none, the dialog says so and AI drafting is not offered.
3. **Add my input**: describe what you actually did, and choose which role gets the new bullet. The AI only phrases what you typed.
4. **Let AI draft from my resume**: appears only when evidence exists, and drafts one bullet using only that evidence.
5. **I haven't used this** marks an honest gap.

Other paths in the same dialog: **Add to Skills** lists the keyword under Skills once there is evidence or you tick "I have real experience with X". For a gap, the dialog also offers a clearly labelled project idea: something to actually build before it can appear on a resume.

Every draft is shown as a diff first. You **Accept** or **Reject** it, and an accepted change has an **Undo** in the toast that follows.

#### Honest gaps

A keyword you have not used is an **honest gap**, not a failure. Marking one removes it from the "to fix" count, keeps it out of your resume, and (in Bridge mode) turns it into a "project to actually build" suggestion. You can mark gaps in the interview or later in this dialog, and undo either. The score still counts the keyword as missing: it describes your resume honestly, not your odds.

### 8. Fit it on one page

![Fit to 1 page, before and after](docs/images/screens/fit-before-after.png)

![The Fit to 1 page toggle in the editor](docs/images/screens/fit-to-one-page.png)

1. **Fit to 1 page** shrinks spacing and type together until the resume fits.
2. The text never goes below 9pt. If it still will not fit, trim content rather than squeezing it.
3. The result is a normal PDF with selectable text.
4. The ATS panel stays in view while you tighten.

If you are only a little over, **Tighten wording** in the editor asks the AI to shorten the longest lines, and shows each edit as a diff you can accept or undo.

### 9. Cover letter and export

![The cover letter tab](docs/images/screens/cover-letter.png)

The cover letter has its own tab, uses the same template and colour, and exports the same ways.

![Export bar](docs/images/screens/export-bar.png)

1. **PDF** is the browser's print-to-PDF of the preview: real selectable text that ATS parsers can read.
2. **`.tex`** is LaTeX source in the Classic style, for Overleaf or your own toolchain.
3. **`.json`** is your structured data, for backups or the [command line](#command-line).

None of these carries a watermark, ever.

### Light, dark and phone

The app follows your system theme, with a toggle in the header. It is usable at phone width too.

<table>
  <tr>
    <td><img src="docs/images/screens/editor-light.png" alt="Editor in the light theme"></td>
    <td width="30%"><img src="docs/images/screens/phone-editor.png" alt="Editor at phone width"></td>
  </tr>
  <tr>
    <td align="center">Light theme</td>
    <td align="center">Phone</td>
  </tr>
</table>

## Tips for best results

<details>
<summary><b>Write good notes</b></summary>

- Include the facts only you know: where, roughly when, what you built or ran, and any numbers you remember. The app never adds them.
- A line like "helped with reports" stays vague. Say what you did, for whom, with which tools.
- Include email, phone and links in the notes; they are picked up for the contact line.
- Short is fine. A few lines about school and one project is enough to start, and you can add more in the editor.

</details>

<details>
<summary><b>Paste a good job description</b></summary>

- Paste the whole posting: responsibilities, requirements, tools and company name. Skipping the "nice to have" list costs you keywords.
- Strip site chrome (menus, "similar jobs", cookie banners). It adds noise.
- One posting per run. Tailoring to two roles at once produces a resume that suits neither.

</details>

<details>
<summary><b>Make your interview answers count</b></summary>

- Specifics beat adjectives. "Cut failed runs 35% across 40 pipelines" becomes a bullet. "I am good at reliability" does not.
- Answer from memory, not from the job description. If the real answer is "only in a side project", say that: it is labelled correctly and still helps.
- Pick **Strict** if you want zero new angles, **Reframe** for most applications, **Bridge** when a must-have is missing and you are willing to build something small.

</details>

<details>
<summary><b>Read the ATS panel sensibly</b></summary>

- 100% is not the goal. Aim to cover the must-haves you truly have.
- Matching is whole-word and case-insensitive, so "Java" does not match "JavaScript". Spell skills the way the posting does ("Postgres" and "PostgreSQL" are different words).
- A red must-have you cannot honestly claim is a good candidate for a Bridge project.

</details>

<details>
<summary><b>Get to one page</b></summary>

- Turn on **Fit to 1 page** first. If the text starts to look small, cut the weakest bullets instead.
- Hide a section you do not need with its **Hide** button, or reorder sections by dragging or with the arrows.
- Use **Tighten wording** for the last few lines.

</details>

## Templates

![Four templates: Classic, Harvard, Modern, Deedy](docs/images/screens/templates.png)

| Template    | Style                                         | Good for                               |
| ----------- | --------------------------------------------- | -------------------------------------- |
| **Classic** | Serif, ruled section headings                 | Most roles; the one `.tex` export uses |
| **Harvard** | Plain, centred, no rules. Very formal         | Academia, law, finance                 |
| **Modern**  | Clean sans-serif with an accent colour        | Tech and product roles                 |
| **Deedy**   | Two columns, skills and education on the side | Dense resumes with many skills         |

Every template puts real, selectable text in a simple layout (no text-as-image, no tables of boxes), which is what ATS parsers want.

## Click and keyboard shortcuts

| Action                               | What happens                                            |
| ------------------------------------ | ------------------------------------------------------- |
| Click a line in the preview          | Jumps to its field in the editor and selects that line  |
| Double-click a bullet or the summary | Opens the AI rewrite popover                            |
| `Esc`                                | Closes the rewrite popover                              |
| Drag a section handle, or use arrows | Reorders sections; **Hide** removes one from the output |
| Click a completed step in the header | Goes back to it; your edits are kept                    |
| Theme button (header)                | Cycles system, light and dark                           |

## Privacy and truthfulness

<p align="center">
  <img src="docs/images/privacy.svg" alt="Your data stays in your browser. Only the text each request needs goes, over HTTPS, to the AI provider you chose. There is no Resume Forge server." width="100%">
</p>

- **No server of ours.** The app is static files. Your browser calls your chosen provider directly. There are no accounts and no analytics.
- **Your resume, notes and job text** are saved in `localStorage` so a refresh does not lose your work. The trash button in the header wipes everything the app stored.
- **Your API key** lives in this tab's session storage. It is written to `localStorage` only if you tick **Remember this key on this device**.
- **What the provider sees:** the resume text (or, when building, your notes), job text and answers needed for each request. Their privacy terms apply to that text, so pick a provider you are comfortable with.
- **No watermark, no paywall,** on any export.
- **Truthfulness is a hard rule: the AI never invents experience.** It drafts only from evidence already in your resume or from what you typed, every draft is shown as a diff with Accept, Reject and Undo, and prompts forbid inventing employers, titles, dates, degrees or metrics. AI rewrites that alter your numbers, names or dates are rejected. Skill gaps are bridged with real projects you build yourself, labelled "(personal project)", never with fake jobs. When you build from notes the same rule holds: the AI only rewords your lines, an employer, date or skill it cannot find in your notes is blanked and flagged for you to confirm, and a reworded line that adds a number, name or date is discarded.

<details>
<summary>Security details for the curious</summary>

A strict Content-Security-Policy (see [`apps/web/public/_headers`](apps/web/public/_headers)) restricts which origins the page may contact: itself, the five AI providers, and a CDN used for the PDF worker and OCR language data. An end-to-end test checks it. Zod parses everything that crosses a boundary: model output, saved state and uploaded JSON.

</details>

## FAQ and troubleshooting

<details>
<summary><b>"The provider rejected your API key"</b></summary>

Check the key is for the provider selected in step 3, with no stray spaces or quotes. Some providers need billing enabled or a project created before the key works. The in-app **Key guide** walks through each provider.

</details>

<details>
<summary><b>"Rate limit reached" or "The provider returned an error"</b></summary>

Free tiers are small. Resume Forge already waits and retries briefly; if the message stays, wait a minute and retry, or switch provider in step 3. Groq with the default `openai/gpt-oss-120b` is the most dependable free option; Gemini's free tier is tight and often rate limited. A 404 means the model id is unknown or retired: clear the Model field to use the default. Your resume and job text are kept.

</details>

<details>
<summary><b>"Could not reach the provider" or a CORS error</b></summary>

Resume Forge calls provider APIs straight from your browser, so the five built-in providers are the ones that allow this. Check your connection and that no ad blocker, VPN or corporate proxy is blocking the provider's domain. A self-hosted copy served with a different Content-Security-Policy may block these calls; keep the `connect-src` list from [`_headers`](apps/web/public/_headers).

</details>

<details>
<summary><b>Do I need an existing resume?</b></summary>

No. Choose **No resume yet? Build one from your notes** on the first screen, paste whatever you remember, and [build one](#build-a-resume-from-your-notes). If you have no AI key either, **Write it myself** gives you a blank resume with your contact details filled in.

</details>

<details>
<summary><b>Why did the app leave something blank, with "We couldn't find ... in your notes"?</b></summary>

The AI proposed an employer, date or skill that your notes do not contain, so it was removed instead of trusted. If it is true, press **It's true, keep it** and it goes back. If not, **Keep it blank** (or **Leave it out**). Adding the detail to your notes and reading them again also works.

</details>

<details>
<summary><b>Will building from notes overwrite the resume I already have?</b></summary>

Yes: the editor holds one resume. The app shows a warning next to **Write it myself** on the AI key step and on Review before it replaces it. Download your current PDF or `.json` first.

</details>

<details>
<summary><b>"The model returned something unusable"</b></summary>

Smaller models sometimes break the required JSON format. Retry once, or put a stronger model in the optional **Model** field in step 3.

</details>

<details>
<summary><b>What is an "honest gap"? Will it hurt my score?</b></summary>

It is a keyword from the job that you have genuinely not used. Mark it with **I have not used X** in the interview or **I haven't used this** in the keyword dialog. It stays out of your resume, and your score still counts it as missing, because that is the truth. Recruiters can tell the difference between a short skills list and a padded one.

</details>

<details>
<summary><b>Why will the AI not draft a bullet for a red keyword?</b></summary>

The "Let AI draft from my resume" button only appears when your resume (or the text you pasted) already contains evidence for the keyword. With no evidence, the only way forward is to describe what you did yourself, or mark a gap. That is deliberate: a draft with nothing behind it would be an invention.

</details>

<details>
<summary><b>My PDF is a scan or image</b></summary>

If a PDF has no selectable text, the app runs OCR in your browser on the first four pages. The OCR engine and language data are downloaded from a CDN on first use; your file is not uploaded. Check the extracted text before moving on, or paste text instead for best accuracy.

</details>

<details>
<summary><b>The extracted text is garbled</b></summary>

Two-column and designed PDFs often extract badly. Edit the text box in step 1 (it is exactly what the AI reads), or paste text from the original document.

</details>

<details>
<summary><b>How do I clear my data?</b></summary>

Use the trash icon in the header. It removes the saved resume, job, answers, settings and key from this browser. Closing the tab alone clears a key you did not choose to remember.

</details>

<details>
<summary><b>Does the downloaded PDF look like the preview?</b></summary>

Yes, it is generated from the same document. If a PDF viewer shows odd spacing, try another viewer; the file contains real text, not an image.

</details>

## Command line

If you keep a structured `application.json` (the editor's **.json** export, or one written by an AI agent), the CLI renders it to LaTeX and PDF and prints an ATS report:

```sh
node --experimental-strip-types packages/cli/src/main.ts path/to/application.json            # .tex and PDF
node --experimental-strip-types packages/cli/src/main.ts path/to/application.json --no-pdf   # .tex only
```

PDF output needs a LaTeX engine on your `PATH`: [tectonic](https://tectonic-typesetting.github.io/) is preferred, and `latexmk`, `xelatex` and `pdflatex` also work. The `.claude/` folder holds optional agent skills for terminal workflows; see [CLAUDE.md](CLAUDE.md).

## Tech stack and project layout

<p align="center">
  <img src="docs/images/architecture.svg" alt="apps/web and packages/cli both depend on packages/core, which holds schemas, LLM clients, prompts, ATS scoring and LaTeX export" width="100%">
</p>

React 19, Vite, Tailwind, Zustand and React Query on the front; Zod for every boundary; pdf.js for preview and extraction, tesseract.js for OCR; Vitest, Playwright and axe for tests; Cloudflare Workers for static hosting.

| Path            | What                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `apps/web`      | React SPA: wizard, editor, canvas preview, export                                                    |
| `packages/core` | Zod schemas, LLM clients, prompts, LaTeX export, ATS scoring                                         |
| `packages/cli`  | Node CLI: `application.json` to `.tex` and PDF (needs a LaTeX engine)                                |
| `examples/`     | A sample profile in the app's JSON shape                                                             |
| `.claude/`      | Skills and subagents for agent-driven workflows                                                      |
| `docs/`         | [Architecture](docs/architecture.md), [CI/CD](docs/ci-cd.md), [codebase tour](docs/codebase-tour.md) |

Common scripts: `pnpm dev`, `pnpm check` (typecheck, lint, format, tests), `pnpm test`, `pnpm e2e`, `pnpm build`.

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions and the review checklist, [docs/codebase-tour.md](docs/codebase-tour.md) to find your way around, and [docs/ci-cd.md](docs/ci-cd.md) for how checks and deploys run. Releases are automated from conventional commits.

Also see [SECURITY.md](SECURITY.md) for reporting vulnerabilities and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations. The codebase tour also exists as a self-contained page, [docs/codebase-tour.html](docs/codebase-tour.html).

Ground rules that apply to every change: never fabricate experience in prompts or fixtures, parse external data with Zod, put shared logic in `packages/core` with tests, and keep exports free of watermarks.

## License

[MIT](LICENSE)
