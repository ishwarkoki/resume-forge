import { expect, test, type Page } from "@playwright/test";
import {
  expectLinkContrast,
  expectNoA11yViolations,
  expectNoContrastViolations,
  INVENTED_METRIC,
  mockLlm,
  NOTES_TEXT,
  reachBuildEditor,
  reachBuildKey,
  recordToasts,
  reachBuildReview,
  reachEditor,
  RESUME_TEXT,
  JOB_TEXT,
  setTheme,
  UNSUPPORTED_COMPANY,
} from "./helpers.ts";

const PREVIEW = /Resume preview, page 1/;

/** Every text input and textarea value on the page, whatever its label. */
async function fieldValues(page: Page): Promise<string[]> {
  return page
    .locator("input, textarea")
    .evaluateAll((els) =>
      els.map((el) =>
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : "",
      ),
    );
}

test("the door link and /build both open Notes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /No resume yet\? Build one from your notes/ }).click();
  await expect(page.getByRole("heading", { name: "Start from your notes." })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/build");
  await expect(page.getByRole("heading", { name: "Start from your notes." })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

for (const theme of ["light", "dark"] as const) {
  test(`every build step passes axe in ${theme} mode`, async ({ page }) => {
    await mockLlm(page);
    await page.goto("/build");
    await setTheme(page, theme);

    await expect(page.getByRole("heading", { name: "Start from your notes." })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("Your notes", { exact: true }).fill(NOTES_TEXT);
    await page.getByRole("button", { name: "Next" }).click();

    await expect(
      page.getByRole("heading", { name: "What should your resume include?" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("button", { name: "Next" }).click();

    await expect(page.getByLabel("API key", { exact: true })).toBeVisible();
    await expect(page.getByText("No AI key?")).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
    await page.getByRole("button", { name: "Read my notes" }).click();

    await expect(page.getByRole("heading", { name: "Here's what we understood." })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("button", { name: "Draft my resume" }).click();

    await expect(page.getByRole("img", { name: PREVIEW })).toBeVisible({ timeout: 30_000 });
    await expectNoA11yViolations(page);
  });
}

test("no-job build: unsupported facts are blanked, a polish that invents a number falls back to the user's words", async ({
  page,
}) => {
  const { calls } = await mockLlm(page);
  await reachBuildReview(page);

  // The invented employer and dates are flagged on the freelance entry and left blank.
  await expect(
    page.getByText(`We couldn't find "${UNSUPPORTED_COMPANY}" in your notes, so we left it blank.`),
  ).toBeVisible();
  await expect(page.getByLabel(/^Company for /).nth(1)).toHaveValue("");
  // The invented skill never reaches Review.
  expect(await fieldValues(page)).not.toContain("Kubernetes");
  expect((await fieldValues(page)).join("\n")).not.toContain("Kubernetes");

  const toasts = await recordToasts(page);
  await page.getByRole("button", { name: "Draft my resume" }).click();
  await expect(page.getByRole("img", { name: PREVIEW })).toBeVisible({ timeout: 30_000 });
  expect(calls).toEqual(["extract", "polish"]);

  // No job: no cover letter tab, and the way into the tailor flow is offered.
  await expect(page.getByRole("tab", { name: "Cover letter" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tailor this resume to a job" })).toBeVisible();
  await expect(page.getByText("Your notes", { exact: true })).toBeVisible();

  // The bullet whose polish added a number keeps the extracted wording; the clean one is reworded.
  const values = await fieldValues(page);
  expect(values.join("\n")).not.toContain(INVENTED_METRIC);
  const text = values.join("\n");
  expect(text).toContain("Ran the morning rush.");
  expect(text).toContain("Trained new hires during the summer.");
  // Employer and dates are never rewritten by the model.
  expect(values).not.toContain(UNSUPPORTED_COMPANY);
  // The toast is honest about the line the guard rejected.
  await expect
    .poll(async () => (await toasts()).join("\n"), { timeout: 30_000 })
    .toMatch(/kept in your words/);
});

test("build with a job posting: ATS panel and cover letter tab appear", async ({ page }) => {
  await mockLlm(page);
  await reachBuildEditor(page, { withJob: true });
  await expect(page.getByRole("tab", { name: "Cover letter" })).toBeVisible();
  await expect(page.locator("li[data-found]").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Tailor this resume to a job" })).toHaveCount(0);
});

test("Write it myself skips the AI and prefills contact details from the notes", async ({
  page,
}) => {
  const { calls } = await mockLlm(page);
  await page.goto("/build");
  await page.getByLabel("Your notes", { exact: true }).fill(NOTES_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Write it myself" }).click();

  await expect(page.getByRole("img", { name: PREVIEW })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Email")).toHaveValue("maya@example.com");
  await expect(page.getByRole("tab", { name: "Cover letter" })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("Tailor this resume to a job carries the built resume into the tailor flow", async ({
  page,
}) => {
  await mockLlm(page);
  await reachBuildEditor(page);
  await page.getByRole("button", { name: "Tailor this resume to a job" }).click();
  await expect(
    page.getByText("Your resume is the starting point. Add the job next."),
  ).toBeVisible();
  await expect(page.getByLabel(/Paste the full job posting/)).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Resume text")).toHaveValue(/Maya Chen/);
});

test("a rejected key shows a friendly error and retry succeeds", async ({ page }) => {
  let reject = true;
  await mockLlm(page, { failAuth: () => reject });
  await reachBuildKey(page);
  await page.getByRole("button", { name: "Read my notes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "rejected your API key" })).toBeVisible();
  reject = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Here's what we understood." })).toBeVisible();
});

test("building warns before replacing a resume already in the editor", async ({ page }) => {
  await mockLlm(page);
  await reachEditor(page);
  await page.goto("/build");
  await page.getByLabel("Your notes", { exact: true }).fill(NOTES_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(
    page.getByText("This replaces the resume in your editor. Download it first to keep it."),
  ).toBeVisible();
});

test("Review fits a 375 px phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockLlm(page);
  await reachBuildReview(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expectNoA11yViolations(page);
});

const KEY_LINKS = /key guide|Get a .* key|Open the .* key page/i;

for (const theme of ["light", "dark"] as const) {
  test(`contrast is explicit and passes on Notes, both key steps and Review in ${theme} mode`, async ({
    page,
  }) => {
    await mockLlm(page);

    // First-screen (tailor) key step.
    await page.goto("/");
    await setTheme(page, theme);
    await page.getByLabel("Resume text").fill(RESUME_TEXT);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByLabel("API key", { exact: true })).toBeVisible();
    await expectNoContrastViolations(page);
    await expectLinkContrast(page, KEY_LINKS);

    // Notes step, with the mirror door link.
    await page.goto("/build");
    await setTheme(page, theme);
    await expect(page.getByRole("heading", { name: "Start from your notes." })).toBeVisible();
    await expectNoContrastViolations(page);
    await expectLinkContrast(page, /Have a resume already\? Tailor it instead/);

    // Build key step.
    await page.getByLabel("Your notes", { exact: true }).fill(NOTES_TEXT);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByLabel("API key", { exact: true })).toBeVisible();
    await expectNoContrastViolations(page);
    await expectLinkContrast(page, KEY_LINKS);

    // Review with flags showing.
    await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
    await page.getByRole("button", { name: "Read my notes" }).click();
    await expect(page.getByRole("heading", { name: "Here's what we understood." })).toBeVisible();
    await expect(page.getByText(/We couldn't find/).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Keep it blank|Leave it out|Got it/ }).first(),
    ).toBeVisible();
    await expectNoContrastViolations(page);
  });
}

test("a truth flag's message stays readable (wider than 200 px) on a 375 px phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockLlm(page);
  await reachBuildReview(page);
  const flag = page.getByText(/We couldn't find/).first();
  await flag.scrollIntoViewIfNeeded();
  const box = await flag.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(200);
});

test("Clear all data removes the notes from storage", async ({ page }) => {
  await mockLlm(page);
  await reachBuildReview(page);
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(before).toContain("Maya Chen");

  await page.getByRole("button", { name: "Clear all data" }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  const after = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(after).not.toContain("Maya Chen");
  expect(after).not.toContain("fake-key-for-tests-123");
});
