import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, JOB_TEXT, mockLlm, RESUME_TEXT } from "./helpers.ts";

test("happy path: resume to editor, with accessibility checks on every step", async ({ page }) => {
  const { calls, models } = await mockLlm(page);
  await page.goto("/");

  // Step 1: resume
  await expect(page.getByRole("heading", { name: /Tailor your resume to any job/ })).toBeVisible();
  await expect(page.getByText(/never leave your browser except to the AI provider/)).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Next" }).click();

  // Step 2: job
  await expect(page.getByLabel(/Paste the full job posting/)).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
  await page.getByRole("button", { name: "Next" }).click();

  // Step 3: key
  await expect(page.getByRole("heading", { name: "Bring your own AI key" })).toBeVisible();
  await expectNoA11yViolations(page);
  await expect(page.getByRole("button", { name: "Analyze" })).toBeDisabled();
  // Groq is the default provider and the empty Model field means its default model.
  await expect(page.getByLabel("Provider")).toContainText("Groq");
  await expect(page.getByLabel("Model (optional)")).toHaveValue("");
  await expect(page.getByLabel("Model (optional)")).toHaveAttribute(
    "placeholder",
    "openai/gpt-oss-120b",
  );
  await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
  await page.getByRole("button", { name: "Analyze" }).click();

  // Step 4: interview
  await expect(page.getByRole("heading", { name: "A few honest questions" })).toBeVisible();
  await expect(page.getByLabel(/Have you used Spark/)).toBeVisible();
  await expectNoA11yViolations(page);
  await page.getByLabel(/Have you used Spark/).fill("Only in a side project, not at work.");
  await page.getByText("Bridge", { exact: true }).click();
  await page.getByRole("button", { name: "Generate documents" }).click();

  // Step 5: editor
  // The preview is the real PDF, drawn on a canvas.
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Ada Lovelace");
  await expectNoA11yViolations(page);
  expect(calls).toEqual(["analyze", "generate"]);
  expect(models).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-120b"]);

  // live preview follows the form
  await page.getByLabel("Full name").fill("Ada King");
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();

  // ATS panel: Spark missing (red), Python found
  await expect(page.locator('li[data-found="false"]', { hasText: "Spark" })).toBeVisible();
  await expect(page.locator('li[data-found="true"]', { hasText: "Python" })).toBeVisible();

  // suggested project -> resume, tagged
  await page.getByRole("button", { name: /I built this: add Spark Taxi Pipeline/ }).click();
  await expect(page.getByLabel("Project 1 name")).toHaveValue(
    "Spark Taxi Pipeline (personal project)",
  );

  // exports
  const tex = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resume as .tex" }).click();
  expect((await tex).suggestedFilename()).toBe("Ada_King_Resume.tex");

  // PDF is generated directly (no print dialog, so no browser header/footer)
  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await pdf).suggestedFilename()).toBe("Ada_King_Resume.pdf");

  // another style re-renders the preview
  await page.getByRole("radio", { name: "Deedy" }).click();
  await expect(page.getByRole("radio", { name: "Deedy" })).toBeChecked();
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();

  // cover letter tab
  await page.getByRole("tab", { name: "Cover letter" }).click();
  await expect(page.getByRole("img", { name: /Cover letter preview, page 1/ })).toBeVisible();
  await expect(page.getByLabel("Salutation")).toBeVisible();
  await expectNoA11yViolations(page);
});

test("a rejected key shows a friendly error and retry succeeds", async ({ page }) => {
  let reject = true;
  await mockLlm(page, { failAuth: () => reject });
  await page.goto("/");
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("API key", { exact: true }).fill("wrong-key-123456");
  await page.getByRole("button", { name: "Analyze" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "rejected your API key" })).toBeVisible();
  reject = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "A few honest questions" })).toBeVisible();
});

test("drafts autosave, the key stays out of localStorage, and Clear all data wipes everything", async ({
  page,
}) => {
  await mockLlm(page);
  await page.goto("/");
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("API key", { exact: true }).fill("session-only-key-123");

  await page.reload();
  // draft restored, step restored, key restored for this session only
  await expect(page.getByLabel("API key", { exact: true })).toHaveValue("session-only-key-123");
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(local).toContain("Ada Lovelace");
  expect(local).not.toContain("session-only-key-123");

  await page.getByRole("button", { name: "Clear all data" }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByLabel("Resume text")).toHaveValue("");
  const after = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(after).not.toContain("Ada Lovelace");
  expect(after).not.toContain("session-only-key-123");
});

test("key guide page is reachable and accessible; layout holds on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("link", { name: "Key guide" }).click();
  await expect(page.getByRole("heading", { name: "Getting an AI key" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Google Gemini" })).toBeVisible();
  await expectNoA11yViolations(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
