import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const RESUME_TEXT =
  "Ada Lovelace\nada@example.com | 555-0100 | London\nData Engineer at Analytical Engines Ltd, 2020-2024. Built ETL pipelines in Python processing 2M rows daily. BSc Mathematics, University of London.";
export const JOB_TEXT =
  "Senior Data Engineer at Acme. You will build batch pipelines with Python, Spark and Airflow on AWS.";

const analysis = {
  profile: {
    basics: {
      name: "Ada Lovelace",
      email: "ada@example.com",
      phone: "555-0100",
      location: "London",
      links: [],
    },
    summary: "Data engineer.",
    skills: [{ category: "Languages", items: ["Python", "SQL"] }],
    experience: [
      {
        role: "Data Engineer",
        company: "Analytical Engines Ltd",
        location: "London",
        dates: "2020 - 2024",
        bullets: ["Built ETL pipelines in Python processing 2M rows daily."],
      },
    ],
    projects: [],
    education: [
      {
        school: "University of London",
        degree: "BSc Mathematics",
        location: "",
        dates: "2012 - 2015",
        details: "",
      },
    ],
    certifications: [],
  },
  job: {
    company: "Acme",
    title: "Senior Data Engineer",
    must_have: ["Python", "Spark"],
    nice_to_have: ["Airflow"],
  },
  gaps: ["Spark", "Airflow"],
  questions: [
    { id: "q1", q: "Have you used Spark in production?", why: "Spark is a must-have." },
    { id: "q2", q: "How large were your pipelines?", why: "Scale makes bullets credible." },
  ],
};

/** Messy notes for the build-from-notes flow. Facts here are what the mocked extraction may use. */
export const NOTES_TEXT = [
  "Maya Chen, maya@example.com, 555-0142, Austin TX",
  "Barista at Blue Bottle Coffee, summer 2024. Trained new hires, ran the morning rush, handled the register.",
  "Freelance web design for local shops, built 3 sites with WordPress.",
  "Class project: Budget Tracker app in React and Node for CS 301, fall 2024. Built the expense charts.",
  "UT Austin, BS Computer Science, expected May 2026.",
  "Skills: JavaScript, React, Node, SQL.",
].join("\n");
const BUILD_JOB_TEXT =
  "Junior Web Developer at Acme. You will build React and Node features with a small team and care about clear UI.";
export const UNSUPPORTED_COMPANY = "Self-employed";
export const INVENTED_METRIC = "40%";

/** What the mocked extraction returns: it invents an employer, dates and a skill on purpose. */
function defaultExtraction(withJob: boolean) {
  return {
    profile: {
      basics: {
        name: "Maya Chen",
        email: "maya@example.com",
        phone: "555-0142",
        location: "Austin TX",
        links: [],
      },
      summary: "",
      skills: [
        { category: "Languages", items: ["JavaScript", "React", "Node", "SQL", "Kubernetes"] },
      ],
      experience: [
        {
          role: "Barista",
          company: "Blue Bottle Coffee",
          location: "",
          dates: "summer 2024",
          bullets: ["Trained new hires.", "Ran the morning rush."],
        },
        {
          role: "Freelance web design",
          company: UNSUPPORTED_COMPANY,
          location: "",
          dates: "2021 - 2023",
          bullets: ["Built 3 sites with WordPress."],
        },
      ],
      projects: [
        {
          name: "Budget Tracker",
          tech: "React, Node",
          dates: "fall 2024",
          link: "",
          bullets: ["Built the expense charts."],
        },
      ],
      education: [
        {
          school: "UT Austin",
          degree: "BS Computer Science",
          location: "",
          dates: "expected May 2026",
          details: "",
        },
      ],
      certifications: [],
    },
    job: withJob
      ? {
          company: "Acme",
          title: "Junior Web Developer",
          must_have: ["React", "Node"],
          nice_to_have: ["SQL"],
        }
      : {},
    questions: [],
    unplaced: [],
  };
}

/** What the mocked polish returns: one clean reword and one that invents a metric. */
function defaultPolish(withJob: boolean) {
  return {
    edits: [
      { id: "experience.0.bullets.0", text: "Trained new hires during the summer." },
      {
        id: "experience.0.bullets.1",
        text: `Ran the morning rush, cutting wait times by ${INVENTED_METRIC}.`,
      },
    ],
    summary: "",
    skills: [{ category: "Languages", items: ["JavaScript", "React", "Node", "SQL"] }],
    cover_letter: withJob
      ? {
          date: "",
          recipient: { name: "", title: "Hiring Manager", company: "Acme" },
          salutation: "Dear Hiring Manager,",
          paragraphs: ["I would like to join Acme as a Junior Web Developer."],
          closing: "Sincerely,",
        }
      : null,
  };
}

const DAG_BULLET = "Scheduled nightly DAG runs with cron and a custom scheduler.";

function buildGeneration(withEvidence: boolean) {
  const [role] = analysis.profile.experience;
  const experience = role
    ? [{ ...role, bullets: withEvidence ? [...role.bullets, DAG_BULLET] : role.bullets }]
    : [];
  return { ...generation, resume: { ...generation.resume, experience } };
}

const generation = {
  resume: { ...analysis.profile, summary: "Data engineer who builds reliable Python pipelines." },
  cover_letter: {
    date: "June 1, 2026",
    recipient: { name: "Pat", title: "Hiring Manager", company: "Acme" },
    salutation: "Dear Pat,",
    paragraphs: ["I would love to join Acme as a Senior Data Engineer."],
    closing: "Sincerely,",
  },
  suggested_projects: [
    {
      skill: "Spark",
      name: "Spark Taxi Pipeline",
      tech: "Spark, Parquet",
      plan: "Process the public NYC taxi dataset in three milestones.",
      bullets: ["Processed 10M trips with PySpark."],
    },
  ],
};

interface ChatBody {
  model?: string;
  messages?: { role?: string; content?: string }[];
}

/** OpenAI-compatible chat completion, which is what the default provider (Groq) speaks. */
function chatReply(payload: unknown): { choices: { message: { content: string } }[] } {
  return { choices: [{ message: { content: JSON.stringify(payload) } }] };
}

/** Mocks every LLM origin. Pass `failAuth` to simulate a rejected key. */
export async function mockLlm(
  page: Page,
  opts: {
    failAuth?: () => boolean;
    rewriteText?: string;
    /** What the keyword-drafting call returns. */
    draftText?: string;
    /** Put a bullet that shows Airflow under another name into the generated resume. */
    withEvidence?: boolean;
    /** Raw reply to the notes-extraction call (default: NOTES_TEXT with an invented employer). */
    extraction?: unknown;
    /** Raw reply to the polish call (default: one clean edit, one that invents a metric). */
    polish?: unknown;
  } = {},
): Promise<{ calls: string[]; models: string[] }> {
  const calls: string[] = [];
  const models: string[] = [];
  await page.route("**/api.groq.com/**", async (route) => {
    if (opts.failAuth?.()) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: '{"error":"bad key"}',
      });
      return;
    }
    const body = route.request().postDataJSON() as ChatBody;
    models.push(body.model ?? "");
    const system = body.messages?.find((m) => m.role === "system")?.content ?? "";
    const userText = body.messages?.find((m) => m.role === "user")?.content ?? "";
    const isExtract = system.includes("You turn a person's own notes into resume data.");
    const isPolish = system.includes("You polish resume lines written from a person's own notes.");
    const isAnalyze = system.includes("resume strategist");
    const isRewrite = system.includes("reword ONE line");
    const isDraft = system.includes("ONE resume bullet");
    const kind = isExtract
      ? "extract"
      : isPolish
        ? "polish"
        : isDraft
          ? "draft"
          : isRewrite
            ? "rewrite"
            : isAnalyze
              ? "analyze"
              : "generate";
    calls.push(kind);
    const payload = isExtract
      ? (opts.extraction ?? defaultExtraction(userText.includes("JOB DESCRIPTION:")))
      : isPolish
        ? (opts.polish ?? defaultPolish(userText.includes('"job_description"')))
        : isDraft
          ? { text: opts.draftText ?? "" }
          : isRewrite
            ? { text: opts.rewriteText ?? "" }
            : isAnalyze
              ? analysis
              : buildGeneration(opts.withEvidence === true);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(chatReply(payload)),
    });
  });
  for (const origin of [
    "generativelanguage.googleapis.com",
    "openrouter.ai",
    "api.anthropic.com",
    "api.openai.com",
  ]) {
    await page.route(`**/${origin}/**`, (route) => route.abort());
  }
  return { calls, models };
}

export async function expectNoA11yViolations(page: Page): Promise<void> {
  // Axe samples colours at call time: let finite entry animations (fade/rise) settle first,
  // otherwise text mid-fade reads as low contrast and the check is flaky across browsers.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page })
    .exclude("[data-sonner-toaster]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

/** Lets finite entry animations settle so colours are read at rest. */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

/** Runs axe with only the color-contrast rule, explicitly enabled, over the whole page. */
export async function expectNoContrastViolations(page: Page): Promise<void> {
  await settleAnimations(page);
  const results = await new AxeBuilder({ page })
    .exclude("[data-sonner-toaster]")
    .withRules(["color-contrast"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
  // The rule must really have run, not been skipped as inapplicable.
  expect(results.passes.some((p) => p.id === "color-contrast")).toBe(true);
}

/**
 * Direct WCAG contrast of the matching links or link-styled buttons' text against their effective background, which
 * does not depend on axe's own sampling. Fails when no link matches, so a rename cannot hide it.
 */
export async function expectLinkContrast(
  page: Page,
  name: RegExp,
  min = 4.5,
): Promise<{ text: string; ratio: number }[]> {
  await settleAnimations(page);
  const found = await page.evaluate(
    ({ source, flags }) => {
      const re = new RegExp(source, flags);
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("no canvas");
      const rgba = (css: string): [number, number, number, number] => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "#000";
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
      };
      const lum = (c: number[]) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(c[0] ?? 0) + 0.7152 * f(c[1] ?? 0) + 0.0722 * f(c[2] ?? 0);
      };
      const backdrop = (el: Element): number[] => {
        let bg: number[] = [255, 255, 255];
        const chain: Element[] = [];
        for (let n: Element | null = el; n; n = n.parentElement) chain.push(n);
        for (const n of chain.reverse()) {
          const c = rgba(getComputedStyle(n).backgroundColor);
          const a = c[3];
          bg = bg.map((v, i) => (c[i] ?? 0) * a + v * (1 - a));
        }
        return bg;
      };
      return Array.from(document.querySelectorAll("a, button"))
        .filter((a) => re.test(a.textContent ?? "") && a.getClientRects().length > 0)
        .map((a) => {
          const fg = rgba(getComputedStyle(a).color);
          const bg = backdrop(a);
          const fgc = [0, 1, 2].map((i) => (fg[i] ?? 0) * fg[3] + (bg[i] ?? 0) * (1 - fg[3]));
          const [hi, lo] = [Math.max(lum(fgc), lum(bg)), Math.min(lum(fgc), lum(bg))];
          return { text: (a.textContent ?? "").trim(), ratio: (hi + 0.05) / (lo + 0.05) };
        });
    },
    { source: name.source, flags: name.flags },
  );
  expect(found.length, `no visible link matches ${name}`).toBeGreaterThan(0);
  for (const f of found) {
    expect(f.ratio, `contrast of link "${f.text}"`).toBeGreaterThanOrEqual(min);
  }
  return found;
}

/** Walks the wizard with the mocked LLM until the interview step is showing. */
export async function reachInterview(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByRole("heading", { name: "A few honest questions" })).toBeVisible();
}

/** Walks the wizard with the mocked LLM until the editor is showing the resume preview. */
export async function reachEditor(page: Page): Promise<void> {
  await reachInterview(page);
  await page.getByLabel(/Have you used Spark/).fill("Only in a side project.");
  await page.getByText("Bridge", { exact: true }).click();
  await page.getByRole("button", { name: "Generate documents" }).click();
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();
}

/** Records every toast's text from now on, so a short toast is not missed while the editor renders. */
export async function recordToasts(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { __toasts: seen });
    new MutationObserver(() => {
      document.querySelectorAll("[data-sonner-toast]").forEach((el) => {
        if (el.textContent) seen.add(el.textContent);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  return () =>
    page.evaluate(() => {
      const seen: unknown = Reflect.get(window, "__toasts");
      return seen instanceof Set ? Array.from(seen as Set<string>) : [];
    });
}

/** Switches the theme class directly (the app defaults to dark). */
export async function setTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.evaluate(
    (t) => document.documentElement.classList.toggle("dark", t === "dark"),
    theme,
  );
}

/** Opens /build (the deep link) and fills the notes, with an optional job posting, up to the AI key step. */
export async function reachBuildKey(page: Page, opts: { withJob?: boolean } = {}): Promise<void> {
  await page.goto("/build");
  await page.getByLabel("Your notes", { exact: true }).fill(NOTES_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(
    page.getByRole("heading", { name: "What should your resume include?" }),
  ).toBeVisible();
  if (opts.withJob === true) {
    await page.getByText("Aiming at a specific job? (optional)").click();
    await page.getByLabel("Job posting (optional)").fill(BUILD_JOB_TEXT);
  }
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
}

/** Walks the build track with the mocked LLM until Review is showing. */
export async function reachBuildReview(
  page: Page,
  opts: { withJob?: boolean } = {},
): Promise<void> {
  await reachBuildKey(page, opts);
  await page.getByRole("button", { name: "Read my notes" }).click();
  await expect(page.getByRole("heading", { name: "Here's what we understood." })).toBeVisible();
}

/** Walks the build track with the mocked LLM until the editor shows the resume preview. */
export async function reachBuildEditor(
  page: Page,
  opts: { withJob?: boolean } = {},
): Promise<void> {
  await reachBuildReview(page, opts);
  await page.getByRole("button", { name: "Draft my resume" }).click();
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible({
    timeout: 30_000,
  });
}
