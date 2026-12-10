import { expect, test, type Page } from "@playwright/test";
import { mockLlm, reachEditor } from "./helpers.ts";

const BULLET = "Built ETL pipelines in Python processing 2M rows daily.";
const REWRITTEN = "Engineered ETL pipelines in Python processing 2M rows daily.";

test("double-click a bullet in the preview, rewrite it for the job, accept", async ({ page }) => {
  const { calls } = await mockLlm(page, { rewriteText: REWRITTEN });
  await reachEditor(page);
  await expect(page.getByText(/Click text to jump to it/)).toBeVisible();

  const bullets = page.getByLabel(/Role 1 bullets/);
  await expect(bullets).toHaveValue(BULLET);

  // The preview's invisible text layer carries the words of the bullet.
  const word = page.locator(".pdf-text-layer span", { hasText: "Built ETL" }).first();
  await word.dblclick();

  // Jumped to the matching field, with the bullet's line selected.
  await expect(bullets).toBeFocused();
  await expect
    .poll(() =>
      bullets.evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
    )
    .toBe(BULLET);

  await page.getByRole("button", { name: "Rewrite for this job" }).click();
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  expect(calls).toContain("rewrite");
  await page.getByRole("button", { name: "Accept" }).click();

  await expect(bullets).toHaveValue(REWRITTEN);
  await expect(page.getByTestId("rewrite-popover")).toHaveCount(0);
  // The preview follows the form.
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();
});

test("rejecting a rewrite leaves the bullet alone, and facts only navigate", async ({ page }) => {
  await mockLlm(page, { rewriteText: REWRITTEN });
  await reachEditor(page);

  await page.locator(".pdf-text-layer span", { hasText: "Built ETL" }).first().dblclick();
  await page.getByRole("button", { name: "Rewrite for this job" }).click();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByLabel(/Role 1 bullets/)).toHaveValue(BULLET);

  // A section heading is not a field: it scrolls its card into view.
  await page.getByLabel(/Role 1 bullets/).blur();
  await page.locator(".pdf-text-layer span", { hasText: /^EXPERIENCE$/ }).dblclick();
  await expect(page.locator("#section-experience")).toBeInViewport();
  await expect(page.locator("#section-experience")).toBeFocused();
  await expect(page.getByTestId("rewrite-popover")).toHaveCount(0);

  // A company name is a fact: jump to its field, no rewrite offered.
  await page.locator(".pdf-text-layer span", { hasText: "Analytical Engines" }).first().dblclick();
  await expect(page.getByLabel("Role 1 company")).toBeFocused();
  await expect(page.getByRole("button", { name: "Rewrite for this job" })).toHaveCount(0);
});

/** The text-layer run showing `text` (Modern and Deedy draw headings letter-spaced). */
const run = (page: Page, text: string | RegExp) =>
  page.locator(".pdf-text-layer span", { hasText: text }).first();
const spaced = (word: string): RegExp => new RegExp(`^${[...word].join(" ?")}$`, "i");

async function pickTemplate(page: Page, name: string): Promise<void> {
  await page.getByRole("radio", { name }).click();
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();
  // Wait for the new preview's text layer (the old one is swapped out when ready).
  await page.waitForTimeout(1200);
}

async function resetFocus(page: Page): Promise<void> {
  await page.getByLabel("Full name").focus();
  await page.getByLabel("Full name").evaluate((el) => {
    el.closest("div.overflow-y-auto")?.scrollTo(0, 0);
  });
  await page.waitForTimeout(600);
}

for (const [template, headings] of [
  ["Classic", false],
  ["Harvard", false],
  ["Modern", true],
  ["Deedy", true],
] as const) {
  test(`single click on preview text navigates the editor (${template})`, async ({ page }) => {
    await mockLlm(page, { rewriteText: REWRITTEN });
    await reachEditor(page);
    if (template !== "Classic") await pickTemplate(page, template);
    const heading = (word: string): RegExp =>
      headings ? spaced(word) : new RegExp(`^${word}$`, "i");

    // A section heading goes to that section's card, focused and highlighted.
    await resetFocus(page);
    await run(page, heading("EXPERIENCE")).click();
    await expect(page.locator("#section-experience")).toBeFocused();
    await expect(page.locator("#section-experience")).toBeInViewport();
    await expect(page.locator("#section-experience")).toHaveClass(/field-flash/);

    await resetFocus(page);
    await run(page, heading("SUMMARY")).click();
    await expect(page.locator("#section-summary")).toBeFocused();

    // A bullet goes to its line; a single click never opens the rewrite popover.
    await resetFocus(page);
    const bullets = page.getByLabel(/Role 1 bullets/);
    await run(page, /Built ETL/).click();
    await expect(bullets).toBeFocused();
    await expect(bullets).toBeInViewport();
    await expect
      .poll(() =>
        bullets.evaluate((el: HTMLTextAreaElement) =>
          el.value.slice(el.selectionStart, el.selectionEnd),
        ),
      )
      .toBe(BULLET);
    await page.waitForTimeout(500);
    await expect(page.getByTestId("rewrite-popover")).toHaveCount(0);

    // A skills row.
    await resetFocus(page);
    await run(page, "Python, SQL").click();
    await expect(page.locator("#f-skills-0-items")).toBeFocused();

    // The education block goes to its fields.
    await resetFocus(page);
    await run(page, "BSc Mathematics").click();
    await expect(page.locator("#f-education-0-degree")).toBeFocused();
    await resetFocus(page);
    await run(page, "University of London").click();
    await expect(page.locator("#f-education-0-school")).toBeFocused();

    // Header: the name and the contact line go to Contact fields.
    await resetFocus(page);
    await page.getByLabel("Role 1 bullets").focus();
    await run(page, "Ada Lovelace").click();
    await expect(page.locator("#f-basics-name")).toBeFocused();
    await expect(page.locator("#f-basics-name")).toBeInViewport();
    // Classic and Harvard draw the whole contact line as one run: the pointer picks the piece.
    await run(page, /ada@example\.com/).click({ position: { x: 4, y: 3 } });
    await expect(page.locator("#f-basics-email")).toBeFocused();
  });
}

test("a double-click after a click still offers the rewrite once, and headings never do", async ({
  page,
}) => {
  await mockLlm(page, { rewriteText: REWRITTEN });
  await reachEditor(page);
  await page.getByRole("radio", { name: "Deedy" }).click();
  await page.waitForTimeout(1500);
  await run(page, /Built ETL/).dblclick();
  await expect(page.getByTestId("rewrite-popover")).toBeVisible();
  await expect(page.getByLabel(/Role 1 bullets/)).toBeFocused();
  await page.keyboard.press("Escape");
  await run(page, spaced("EXPERIENCE")).dblclick();
  await expect(page.locator("#section-experience")).toBeFocused();
  await expect(page.getByTestId("rewrite-popover")).toHaveCount(0);
});
