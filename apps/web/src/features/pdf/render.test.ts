// @vitest-environment node
import { DEFAULT_LAYOUT, ResumeSchema, TEMPLATE_IDS, type Layout } from "@resume-forge/core";
import { describe, expect, it } from "vitest";
import { sampleGeneration } from "@/test/fixtures.ts";
import { renderPdf } from "./render.ts";

const { resume, cover_letter: letter } = sampleGeneration;

async function pdfText(blob: Blob): Promise<{ pages: number; text: string }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    verbosity: 0,
  }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    text += content.items.map((it) => ("str" in it ? it.str : "")).join("\n") + "\n";
  }
  return { pages: doc.numPages, text };
}

describe("renderPdf", () => {
  for (const template of TEMPLATE_IDS) {
    it(`renders a real-text resume with the ${template} template`, async () => {
      const layout: Layout = { ...DEFAULT_LAYOUT, template };
      const { blob, lost } = await renderPdf("resume", resume, letter, layout);
      expect(blob.type).toBe("application/pdf");
      expect(lost).toEqual([]);
      const { pages, text } = await pdfText(blob);
      expect(pages).toBe(1);
      expect(text).toContain("Ada Lovelace");
      expect(text).toContain("ETL pipelines");
      // No browser print furniture: no URL, no timestamps.
      expect(text).not.toMatch(/localhost|https?:\/\/|about:blank/);
    }, 30_000);
  }

  it("honors section order and hidden sections", async () => {
    const layout: Layout = {
      template: "classic",
      order: ["education", "experience", "summary", "skills", "projects", "certifications"],
      hidden: ["skills"],
    };
    const { blob } = await renderPdf("resume", resume, letter, layout);
    const text = (await pdfText(blob)).text.toLowerCase();
    expect(text.indexOf("education")).toBeGreaterThan(-1);
    expect(text.indexOf("education")).toBeLessThan(text.indexOf("experience"));
    expect(text).not.toContain("technical skills");
  }, 30_000);

  it("renders the cover letter", async () => {
    const { blob } = await renderPdf("cover", resume, letter, DEFAULT_LAYOUT);
    const { text } = await pdfText(blob);
    expect(text).toContain("I would love to join Acme.");
  }, 30_000);

  it("never prints a placeholder name or an empty section for blank entries", async () => {
    const blank = ResumeSchema.parse({
      summary: "Just a summary.",
      experience: [{ role: "", company: "", location: "", dates: "", bullets: [""] }],
    });
    const { blob } = await renderPdf("resume", blank, letter, DEFAULT_LAYOUT);
    const text = (await pdfText(blob)).text.toLowerCase();
    expect(text).toContain("just a summary.");
    expect(text).not.toContain("your name");
    expect(text).not.toContain("experience");
  }, 30_000);

  it("wraps unbreakable text inside the page instead of clipping it", async () => {
    const wide = ResumeSchema.parse({
      basics: { name: "Ada" },
      experience: [{ role: "Dev", company: "Acme", bullets: ["x".repeat(300)] }],
    });
    const { blob } = await renderPdf("resume", wide, letter, DEFAULT_LAYOUT);
    const { text } = await pdfText(blob);
    expect(text.replace(/[\s-]/g, "")).toContain("x".repeat(300));
  }, 30_000);

  it("keeps every bullet of an entry taller than a page", async () => {
    const bullets = Array.from({ length: 90 }, (_, i) => `Shipped item number ${i} with detail`);
    const big = ResumeSchema.parse({
      basics: { name: "Ada" },
      experience: [{ role: "Dev", company: "Acme", bullets }],
    });
    const { blob } = await renderPdf("resume", big, letter, DEFAULT_LAYOUT);
    const { pages, text } = await pdfText(blob);
    expect(pages).toBeGreaterThan(1);
    expect(text).toContain("Shipped item number 89 with detail");
  }, 30_000);
});

describe("cover letter sign-off", () => {
  it("prints the closing and the name exactly once, even when the model repeated them", async () => {
    const messy = {
      ...letter,
      paragraphs: [
        "I would love to join Acme.",
        "Thank you for your time.",
        "Sincerely,",
        "Ada Lovelace",
      ],
      closing: "Sincerely,\nAda Lovelase",
    };
    const { blob } = await renderPdf("cover", resume, messy, DEFAULT_LAYOUT);
    const { text } = await pdfText(blob);
    expect(text.match(/Sincerely/g)).toHaveLength(1);
    expect(text.match(/Ada Lovelace/g)).toHaveLength(2); // header + signature
    expect(text).not.toContain("Lovelase");
  }, 30_000);
});
