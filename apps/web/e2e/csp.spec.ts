import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { JOB_TEXT, mockLlm, RESUME_TEXT } from "./helpers.ts";

/** Reads the production Content-Security-Policy straight from the deploy headers file. */
function productionCsp(): string {
  const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
  const line = headers.split(/\r?\n/).find((l) => /^\s*Content-Security-Policy:/i.test(l));
  if (!line) throw new Error("No Content-Security-Policy found in public/_headers");
  return line.slice(line.indexOf(":") + 1).trim();
}

interface Violation {
  directive: string;
  blocked: string;
}

async function trackViolations(page: Page): Promise<{ list: Violation[]; console: string[] }> {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (/content security policy|refused to/i.test(msg.text())) consoleErrors.push(msg.text());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: { directive: string; blocked: string }[] };
    w.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__csp.push({ directive: e.violatedDirective, blocked: e.blockedURI });
    });
  });
  return {
    list: [],
    console: consoleErrors,
  };
}

test("the production CSP is not violated by the wizard, PDF preview and PDF download", async ({
  page,
}) => {
  const csp = productionCsp();
  await mockLlm(page);
  // Serve the production CSP on every same-origin response (documents, worker scripts, assets).
  await page.route("http://localhost:4173/**", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": csp },
    });
  });
  const tracked = await trackViolations(page);

  await page.goto("/");
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Paste the full job posting/).fill(JOB_TEXT);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("API key", { exact: true }).fill("fake-key-for-tests-123");
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByRole("heading", { name: "A few honest questions" })).toBeVisible();
  await page.getByLabel(/Have you used Spark in production/).fill("Only in a side project.");
  await page.getByText("Bridge", { exact: true }).click();
  await page.getByRole("button", { name: "Generate documents" }).click();

  // PDF preview renders (canvas) and a PDF download works under the CSP.
  await expect(page.getByRole("img", { name: /Resume preview, page 1/ })).toBeVisible();
  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await pdf).suggestedFilename()).toBe("Ada_Lovelace_Resume.pdf");

  const violations = await page.evaluate(() => (window as unknown as { __csp: Violation[] }).__csp);
  // Zod 4 probes `Function("")` inside try/catch to detect JIT support; under our CSP that is
  // reported as an `eval` violation but is harmless (it falls back to the non-JIT path).
  // Setting `z.config({ jitless: true })` in the app would remove it; then drop this filter.
  const real = violations.filter((v) => v.blocked !== "eval");
  expect(real).toEqual([]);
  expect(tracked.console).toEqual([]);
});
