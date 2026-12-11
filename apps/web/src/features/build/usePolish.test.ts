import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PolishOutcome } from "@resume-forge/core";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleExtraction } from "./fixtures.test-util.ts";
import { polishToast, usePolish } from "./usePolish.ts";

const { completeJson } = vi.hoisted(() => ({ completeJson: vi.fn() }));
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  completeJson,
}));

const outcome = (o: Partial<PolishOutcome>): PolishOutcome => ({
  resume: sampleExtraction().profile,
  coverLetter: null,
  drafted: 0,
  kept: 0,
  summary: "kept",
  skillsDropped: 0,
  letter: "none",
  rejected: [],
  ...o,
});

describe("polishToast", () => {
  it("counts drafted and kept lines honestly", () => {
    expect(polishToast(outcome({ drafted: 5 }), false)).toBe("Drafted 5 lines from your notes.");
    expect(polishToast(outcome({ drafted: 1, kept: 1 }), false)).toMatch(
      /^Drafted 1 line\. 1 kept in your words/,
    );
    expect(polishToast(outcome({ drafted: 4, kept: 1 }), false)).toBe(
      "Drafted 4 lines. 1 kept in your words because the AI added things your notes don't say.",
    );
    expect(polishToast(outcome({ kept: 3 }), false)).toBe(
      "We kept your own wording: the AI's version added things your notes don't say.",
    );
  });
  it("offers a summary when one was wanted and none survived", () => {
    expect(polishToast(outcome({ drafted: 2, summary: "none" }), true)).toMatch(
      /Write a summary, or double-click it in the preview to improve it\.$/,
    );
    expect(polishToast(outcome({ drafted: 2, summary: "none" }), false)).not.toMatch(/summary/);
  });
});

describe("usePolish", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeJson.mockReset();
    useBuild.getState().reset();
    useWizard.getState().reset();
    useSettings.setState({ apiKey: "k".repeat(12) });
    useBuild.getState().setNotes("barista at Blue Bottle summer 2024. Trained 2 new hires.");
    useBuild.getState().setSections(["experience", "projects", "education", "skills"], ["summary"]);
    useBuild.getState().setExtraction(sampleExtraction());
  });

  it("falls back to the user's own line when the AI adds a number, and opens the editor", async () => {
    completeJson.mockResolvedValue({
      edits: [
        { id: "experience.0.bullets.0", text: "Trained 2 new hires and cut wait times by 40%" },
        { id: "projects.0.bullets.0", text: "Built a bot for a club of about 300 members" },
      ],
      summary: "",
      skills: [],
      cover_letter: null,
    });
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const { result } = renderHook(() => usePolish(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    result.current.mutate();
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    const w = useWizard.getState();
    expect(w.step).toBe("editor");
    expect(w.origin).toBe("build");
    expect(w.resume?.experience[0]?.bullets[0]).not.toContain("40%");
    expect(w.resume?.experience[0]?.bullets[0]).toBe("Trained 2 new hires");
    expect(result.current.data?.outcome.kept).toBeGreaterThan(0);
    expect(w.resume?.experience[0]?.company).toBe("");
    expect(w.coverLetter).toBeTruthy();
  });
});
