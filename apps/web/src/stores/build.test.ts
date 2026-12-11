import { BuildExtractionSchema, presetLayout } from "@resume-forge/core";
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "@/lib/storage.ts";
import { sampleResume } from "@/test/fixtures.ts";
import { useBuild } from "./build.ts";

const extraction = BuildExtractionSchema.parse({ profile: sampleResume, job: null });

beforeEach(() => {
  useBuild.getState().reset();
  window.localStorage.clear();
});

describe("build store", () => {
  it("starts on the Experienced preset", () => {
    const s = useBuild.getState();
    expect(s.preset).toBe("experienced");
    expect({ order: s.order, hidden: s.hidden }).toEqual(presetLayout("experienced"));
    expect(s.extraction).toBeNull();
  });

  it("setPreset sets the layout, setSections derives the preset or custom", () => {
    useBuild.getState().setPreset("student");
    expect(useBuild.getState().order).toEqual(presetLayout("student").order);
    expect(useBuild.getState().hidden).toEqual(presetLayout("student").hidden);
    const { order, hidden } = presetLayout("student");
    useBuild.getState().setSections([...order].reverse(), hidden);
    expect(useBuild.getState().preset).toBe("custom");
    useBuild.getState().setSections(order, hidden);
    expect(useBuild.getState().preset).toBe("student");
  });

  it("setExtraction resets everything tied to the previous extraction", () => {
    const s = useBuild.getState();
    s.setAnswer("note-1", "x");
    s.toggleBlank("experience.0.dates");
    s.toggleRemoved("projects.0");
    s.dismissFlag("flag-1");
    s.setKeywordSkipped("Rust", true);
    s.setExtraction(extraction);
    const now = useBuild.getState();
    expect(now.answers).toEqual({});
    expect(now.blanks).toEqual([]);
    expect(now.removed).toEqual([]);
    expect(now.dismissed).toEqual([]);
    expect(now.skippedKeywords).toEqual([]);
    expect(now.extraction).toEqual(extraction);
  });

  it("edits the extracted profile through core path helpers", () => {
    useBuild.getState().setExtraction(extraction);
    useBuild.getState().setField("experience.0.company", "Babbage & Co");
    expect(useBuild.getState().extraction?.profile.experience[0]?.company).toBe("Babbage & Co");
    useBuild.getState().addBullet("experience.0");
    expect(useBuild.getState().extraction?.profile.experience[0]?.bullets).toHaveLength(2);
    useBuild.getState().setField("experience.0.bullets.1", "Wrote the first program");
    useBuild.getState().removeBullet("experience.0.bullets.0");
    expect(useBuild.getState().extraction?.profile.experience[0]?.bullets).toEqual([
      "Wrote the first program",
    ]);
    useBuild.getState().addBullet("experience.9");
    useBuild.getState().addBullet("nonsense");
    expect(useBuild.getState().extraction?.profile.experience).toHaveLength(1);
  });

  it("ignores profile edits when there is no extraction", () => {
    useBuild.getState().setField("summary", "x");
    useBuild.getState().addBullet("experience.0");
    expect(useBuild.getState().extraction).toBeNull();
  });

  it("toggles blanks and removed entries and dismisses a flag once", () => {
    const s = useBuild.getState();
    s.toggleBlank("a");
    s.toggleBlank("a");
    expect(useBuild.getState().blanks).toEqual([]);
    s.toggleRemoved("projects.0");
    expect(useBuild.getState().removed).toEqual(["projects.0"]);
    s.dismissFlag("flag-1");
    s.dismissFlag("flag-1");
    expect(useBuild.getState().dismissed).toEqual(["flag-1"]);
  });

  it("tracks skipped keywords case-insensitively", () => {
    const s = useBuild.getState();
    s.setKeywordSkipped("Spark", true);
    s.setKeywordSkipped("spark", true);
    expect(useBuild.getState().skippedKeywords).toEqual(["spark"]);
    s.setKeywordSkipped("SPARK", false);
    expect(useBuild.getState().skippedKeywords).toEqual([]);
  });

  it("persists under its own key", () => {
    useBuild.getState().setNotes("my notes");
    const raw = window.localStorage.getItem(STORAGE_KEYS.build);
    expect(raw).toContain("my notes");
  });

  it("rehydrates valid state and survives corrupt state", async () => {
    window.localStorage.setItem(
      STORAGE_KEYS.build,
      JSON.stringify({ state: { notes: "kept", preset: "student", jobText: "jd" }, version: 0 }),
    );
    await useBuild.persist.rehydrate();
    expect(useBuild.getState().notes).toBe("kept");
    expect(useBuild.getState().preset).toBe("student");
    expect(useBuild.getState().jobText).toBe("jd");

    window.localStorage.setItem(
      STORAGE_KEYS.build,
      JSON.stringify({
        state: { notes: 5, preset: "x", order: "y", extraction: { profile: 3 }, blanks: 1 },
        version: 0,
      }),
    );
    await useBuild.persist.rehydrate();
    const s = useBuild.getState();
    expect(s.notes).toBe("");
    expect(s.preset).toBe("experienced");
    expect(s.order).toEqual(presetLayout("experienced").order);
    expect(s.extraction).toBeNull();
    expect(s.blanks).toEqual([]);
  });
});
