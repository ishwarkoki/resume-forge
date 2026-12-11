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
    const isAnalyze = system.includes("resume strategist");
    const isRewrite = system.includes("reword ONE line");
    const isDraft = system.includes("ONE resume bullet");
    calls.push(isDraft ? "draft" : isRewrite ? "rewrite" : isAnalyze ? "analyze" : "generate");
    const payload = isDraft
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
