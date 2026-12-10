import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations, mockLlm, reachEditor, reachInterview } from "./helpers.ts";

const score = (page: Page) => page.getByTestId("ats-score");
const pill = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });
const preview = (page: Page) => page.getByRole("img", { name: /Resume preview, page 1/ });

test("the interview asks about every uncovered keyword and tracks what is left", async ({
  page,
}) => {
  await mockLlm(page);
  await reachInterview(page);

  const progress = page.getByTestId("keyword-progress");
  await expect(progress).toContainText("2 keywords left");
  // one question per uncovered keyword (Spark, Airflow) plus the model's own metrics question
  await expect(page.getByLabel(/Have you used Spark/)).toBeVisible();
  await expect(page.getByLabel(/Have you used Airflow/)).toBeVisible();
  await expect(page.getByLabel(/How large were your pipelines/)).toBeVisible();
  await expectNoA11yViolations(page);

  await page.getByLabel(/Have you used Spark/).fill("A side project with taxi data.");
  await expect(progress).toContainText("1 keyword left");
  await page.getByRole("button", { name: "I have not used Airflow" }).click();
  await expect(progress).toContainText("Every keyword is dealt with");
});

test("an uncovered keyword is never a dead end: pill -> own input -> accept -> coverage rises", async ({
  page,
}) => {
  await mockLlm(page, { draftText: "Used Spark in a side project to process taxi trip data." });
  await reachEditor(page);

  await expect(score(page)).toHaveText("43%");
  await pill(page, "Spark").click();
  const dialog = page.getByTestId("keyword-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("kw-jd-context")).toContainText("Python, Spark and Airflow");
  // the interview answer is pre-filled, no evidence -> no AI-from-resume button
  await expect(dialog.getByLabel(/What did you actually do with Spark/)).toHaveValue(
    "Only in a side project.",
  );
  await expect(dialog.getByTestId("kw-no-evidence")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Let AI draft from my resume" })).toHaveCount(0);
  await expectNoA11yViolations(page);

  await dialog
    .getByLabel(/What did you actually do with Spark/)
    .fill("Used Spark in a side project to process taxi trip data");
  await expect(dialog.getByRole("button", { name: "Add my input" })).toBeDisabled();
  await dialog.getByLabel("I have real experience with Spark").check();
  await dialog.getByLabel("Where did you do this?").selectOption("experience.0");
  await dialog.getByRole("button", { name: "Add my input" }).click();

  const diff = dialog.getByTestId("kw-preview");
  await expect(diff).toContainText("New bullet under Data Engineer at Analytical Engines Ltd");
  await expect(diff).toContainText("Used Spark in a side project to process taxi trip data.");
  await expectNoA11yViolations(page);
  await diff.getByRole("button", { name: "Accept" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(score(page)).toHaveText("86%");
  await expect(page.locator('li[data-found="true"]', { hasText: "Spark" })).toBeVisible();
  await expect(page.getByLabel(/Role 1 bullets/)).toHaveValue(/Used Spark in a side project/);
  await expect(preview(page)).toBeVisible();
});

test("AI draft from the resume's own evidence rewords the existing bullet", async ({ page }) => {
  await mockLlm(page, {
    withEvidence: true,
    draftText: "Scheduled nightly DAG runs with Airflow, cron and a custom scheduler.",
  });
  await reachEditor(page);
  await pill(page, "Airflow").click();
  const dialog = page.getByTestId("keyword-dialog");
  await expect(dialog.getByTestId("kw-evidence")).toContainText("Scheduled nightly DAG runs");
  await dialog.getByRole("button", { name: "Let AI draft from my resume" }).click();
  const diff = dialog.getByTestId("kw-preview");
  await expect(diff).toContainText("Reworded bullet");
  await diff.getByRole("button", { name: "Accept" }).click();
  await expect(page.locator('li[data-found="true"]', { hasText: "Airflow" })).toBeVisible();
  await expect(page.getByLabel(/Role 1 bullets/)).toHaveValue(/DAG runs with Airflow/);
});

test("a draft that invents facts is discarded and never reaches the resume", async ({ page }) => {
  await mockLlm(page, {
    withEvidence: true,
    draftText: "Scheduled 400 nightly DAG runs with Airflow at Google.",
  });
  await reachEditor(page);
  await pill(page, "Airflow").click();
  const dialog = page.getByTestId("keyword-dialog");
  await dialog.getByRole("button", { name: "Let AI draft from my resume" }).click();
  await expect(dialog.getByTestId("kw-discarded")).toContainText("protect your facts");
  await expect(dialog.getByTestId("kw-preview")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByLabel(/Role 1 bullets/)).not.toHaveValue(/Airflow/);
});

test("'I haven't used this' marks an honest gap and offers a project to build, not experience", async ({
  page,
}) => {
  await mockLlm(page);
  await reachEditor(page);
  await pill(page, "Spark").click();
  const dialog = page.getByTestId("keyword-dialog");
  await dialog.getByRole("button", { name: /I haven.t used this/ }).click();
  await expect(dialog.getByTestId("kw-skipped")).toBeVisible();
  await expect(dialog.getByTestId("kw-project-idea")).toContainText("Spark Taxi Pipeline");
  await expect(dialog.getByTestId("kw-project-idea")).toContainText("not on your resume");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator('li[data-skipped="true"]', { hasText: "Spark" })).toBeVisible();
  await expect(page.getByTestId("ats-summary")).toContainText("1 marked as honest gaps");
  await expect(score(page)).toHaveText("43%");
  await expect(page.getByLabel("Project 1 name")).toHaveCount(0);
});

test("Fix all walks the remaining keywords one by one, with live coverage", async ({ page }) => {
  await mockLlm(page, { draftText: "Used Airflow in a side project to schedule data loads." });
  await reachEditor(page);
  await page.getByTestId("fix-all").click();
  const dialog = page.getByTestId("keyword-dialog");
  await expect(dialog.getByTestId("kw-position")).toHaveText("Keyword 1 of 2");
  await dialog.getByRole("button", { name: /I haven.t used this/ }).click();
  await expect(dialog.getByTestId("kw-position")).toHaveText("Keyword 2 of 2");
  await dialog
    .getByLabel(/What did you actually do with Airflow/)
    .fill("Used Airflow in a side project to schedule data loads");
  await dialog.getByLabel("I have real experience with Airflow").check();
  await dialog.getByLabel("Where did you do this?").selectOption("experience.0");
  await dialog.getByRole("button", { name: "Add my input" }).click();
  await dialog.getByRole("button", { name: "Accept" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('li[data-found="true"]', { hasText: "Airflow" })).toBeVisible();
  await expect(score(page)).toHaveText("57%");
});

test("keyword pills are keyboard operable", async ({ page }) => {
  await mockLlm(page);
  await reachEditor(page);
  await pill(page, "Spark").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("keyword-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("keyword-dialog")).toHaveCount(0);
  await expect(pill(page, "Spark")).toBeFocused();
});
