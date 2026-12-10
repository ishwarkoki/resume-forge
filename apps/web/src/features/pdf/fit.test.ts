// @vitest-environment node
import { DEFAULT_LAYOUT, ResumeSchema, type Layout } from "@resume-forge/core";
import { describe, expect, it } from "vitest";
import { sampleGeneration } from "@/test/fixtures.ts";
import { countPdfPages } from "./pages.ts";
import { renderPdf } from "./render.ts";
import { FIT_SCALES, MIN_BODY_PT, MIN_PAD_PT, THEMES, scaleTheme } from "./theme.ts";

const letter = sampleGeneration.cover_letter;

/** A resume that runs onto a second page at normal size. */
function longResume(jobs: number, bullets: number) {
  const bullet =
    "Built and maintained data pipelines that processed millions of rows daily, cutting cost.";
  return ResumeSchema.parse({
    ...sampleGeneration.resume,
    experience: Array.from({ length: jobs }, (_, i) => ({
      role: `Engineer ${i + 1}`,
      company: `Company ${i + 1}`,
      location: "London",
      dates: "2020 - 2024",
      bullets: Array.from({ length: bullets }, () => bullet),
    })),
  });
}

describe("scaleTheme", () => {
  it("keeps body text and margins above the readable floors", () => {
    for (const t of Object.values(THEMES)) {
      const small = scaleTheme(t, 0.7);
      expect(small.body).toBeGreaterThanOrEqual(Math.min(t.body, MIN_BODY_PT));
      expect(small.padX).toBeGreaterThanOrEqual(Math.min(t.padX, MIN_PAD_PT));
      expect(small.padY).toBeGreaterThanOrEqual(Math.min(t.padY, MIN_PAD_PT));
      expect(small.space).toBeCloseTo(0.7);
    }
  });
  it("is the identity at scale 1 and the scale list is strictly decreasing", () => {
    expect(scaleTheme(THEMES.classic, 1)).toBe(THEMES.classic);
    expect(FIT_SCALES[0]).toBe(1);
    for (let i = 1; i < FIT_SCALES.length; i++) {
      expect(FIT_SCALES[i]).toBeLessThan(FIT_SCALES[i - 1] ?? 0);
    }
  });
});

describe("renderPdf fit to one page", () => {
  const fitLayout: Layout = { ...DEFAULT_LAYOUT, fit: true };

  it("leaves a short resume alone", async () => {
    const r = await renderPdf("resume", sampleGeneration.resume, letter, fitLayout);
    expect(r.fit).toBe("fits");
    expect(r.pages).toBe(1);
    expect(r.bodyPt).toBe(THEMES.classic.body);
  }, 30_000);

  it("shrinks a resume that spills onto page 2 until it fits", async () => {
    const resume = longResume(5, 6);
    const off = await renderPdf("resume", resume, letter, DEFAULT_LAYOUT);
    expect(off.pages).toBeGreaterThan(1);
    const r = await renderPdf("resume", resume, letter, fitLayout);
    expect(r.pages).toBe(1);
    expect(r.fit).toBe("fits");
    expect(r.bodyPt).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(r.bodyPt).toBeLessThan(THEMES.classic.body);
  }, 60_000);

  it("reports overflow instead of shrinking past the floor", async () => {
    const r = await renderPdf("resume", longResume(8, 8), letter, fitLayout);
    expect(r.fit).toBe("overflow");
    expect(r.pages).toBeGreaterThan(1);
    expect(r.bodyPt).toBeGreaterThanOrEqual(MIN_BODY_PT);
  }, 90_000);

  it("never fits the cover letter, and fit off leaves sizes untouched", async () => {
    const cover = await renderPdf("cover", sampleGeneration.resume, letter, fitLayout);
    expect(cover.fit).toBe("off");
    const off = await renderPdf("resume", longResume(5, 6), letter, DEFAULT_LAYOUT);
    expect(off.fit).toBe("off");
    expect(off.bodyPt).toBe(THEMES.classic.body);
  }, 60_000);
});

describe("countPdfPages", () => {
  it("returns null for bytes that are not a PDF", () => {
    expect(countPdfPages(new TextEncoder().encode("hello"))).toBeNull();
  });
});
