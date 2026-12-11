import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "@/lib/storage.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { PERSONAL_PROJECT_TAG, projectToResumeEntry, useWizard } from "./wizard.ts";

beforeEach(() => {
  useWizard.getState().reset();
});

describe("wizard store", () => {
  it("stores resume source and answers", () => {
    const s = useWizard.getState();
    s.setResumeSource("hello resume", "cv.pdf", true);
    s.setAnswer("q1", "I used Spark on 3 projects");
    const now = useWizard.getState();
    expect(now.resumeText).toBe("hello resume");
    expect(now.fileName).toBe("cv.pdf");
    expect(now.usedOcr).toBe(true);
    expect(now.answers["q1"]).toBe("I used Spark on 3 projects");
  });

  it("tracks skipped keywords case-insensitively and clears them with a new analysis", () => {
    const s = useWizard.getState();
    s.setKeywordSkipped("Spark", true);
    s.setKeywordSkipped("spark", true);
    expect(useWizard.getState().skippedKeywords).toEqual(["spark"]);
    s.setKeywordSkipped("SPARK", false);
    expect(useWizard.getState().skippedKeywords).toEqual([]);
    s.setKeywordSkipped("Rust", true);
    s.setAnswer("kw-1", "x");
    s.setAnalysis({
      profile: sampleGeneration.resume,
      job: sampleJob,
      gaps: [],
      questions: [],
    });
    expect(useWizard.getState().skippedKeywords).toEqual([]);
    expect(useWizard.getState().answers).toEqual({});
  });

  it("appends a suggested project tagged as a personal project, once", () => {
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    const project = sampleGeneration.suggested_projects[0];
    expect(project).toBeDefined();
    if (!project) return;
    useWizard.getState().addSuggestedProject(project);
    useWizard.getState().addSuggestedProject(project);
    const { resume, addedProjects } = useWizard.getState();
    expect(resume?.projects).toHaveLength(1);
    expect(resume?.projects[0]?.name).toBe(`Spark Taxi Pipeline ${PERSONAL_PROJECT_TAG}`);
    expect(addedProjects).toEqual(["Spark Taxi Pipeline"]);
  });

  it("does not double-tag names", () => {
    const entry = projectToResumeEntry({
      skill: "",
      name: `X ${PERSONAL_PROJECT_TAG}`,
      tech: "",
      plan: "",
      bullets: [],
    });
    expect(entry.name).toBe(`X ${PERSONAL_PROJECT_TAG}`);
  });

  it("persists to localStorage and never contains an API key", () => {
    useWizard.getState().setJobText("a job description");
    const raw = window.localStorage.getItem(STORAGE_KEYS.wizard);
    expect(raw).toContain("a job description");
    expect(raw).not.toMatch(/apiKey/i);
  });

  it("falls back to defaults when persisted data is corrupt", async () => {
    window.localStorage.setItem(
      STORAGE_KEYS.wizard,
      JSON.stringify({
        state: { step: "bogus", analysis: { nope: true }, resumeText: 5 },
        version: 0,
      }),
    );
    await useWizard.persist.rehydrate();
    const s = useWizard.getState();
    expect(s.step).toBe("resume");
    expect(s.analysis).toBeNull();
    expect(s.resumeText).toBe("");
  });

  it("a new generation keeps the style but un-hides sections", () => {
    useWizard.getState().setLayout({ template: "deedy", hidden: ["projects"] });
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    expect(useWizard.getState().layout.template).toBe("deedy");
    expect(useWizard.getState().layout.hidden).toEqual([]);
  });

  it("replaceResume swaps the resume and reloads the form", () => {
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    const rev = useWizard.getState().resumeRev;
    useWizard.getState().replaceResume({ ...sampleGeneration.resume, summary: "New" });
    expect(useWizard.getState().resume?.summary).toBe("New");
    expect(useWizard.getState().resumeRev).toBe(rev + 1);
  });

  it("reset clears generated documents", () => {
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    useWizard.getState().reset();
    expect(useWizard.getState().resume).toBeNull();
  });
});

describe("wizard tracks", () => {
  it("starts on the tailor track with no origin", () => {
    const s = useWizard.getState();
    expect(s.track).toBe("tailor");
    expect(s.origin).toBeNull();
  });

  it("setTrack jumps to the first step of the track and is a no-op when already there", () => {
    useWizard.setState({ step: "key" });
    useWizard.getState().setTrack("tailor");
    expect(useWizard.getState().step).toBe("key");
    useWizard.getState().setTrack("build");
    expect(useWizard.getState().track).toBe("build");
    expect(useWizard.getState().step).toBe("notes");
    useWizard.setState({ step: "review" });
    useWizard.getState().setTrack("build");
    expect(useWizard.getState().step).toBe("review");
    useWizard.getState().setTrack("tailor");
    expect(useWizard.getState().step).toBe("resume");
  });

  it("loadBuiltResume sets origin, layout and an empty cover letter, and bumps the rev", () => {
    useWizard.setState({ suggestedProjects: sampleGeneration.suggested_projects });
    const rev = useWizard.getState().resumeRev;
    useWizard.getState().loadBuiltResume({
      resume: sampleGeneration.resume,
      coverLetter: null,
      job: null,
      order: ["education", "skills"],
      hidden: ["summary"],
    });
    const s = useWizard.getState();
    expect(s.origin).toBe("build");
    expect(s.resume).toEqual(sampleGeneration.resume);
    expect(s.coverLetter).not.toBeNull();
    expect(s.job).toBeNull();
    expect(s.layout.order).toEqual(["education", "skills"]);
    expect(s.layout.hidden).toEqual(["summary"]);
    expect(s.suggestedProjects).toEqual([]);
    expect(s.addedProjects).toEqual([]);
    expect(s.resumeRev).toBe(rev + 1);
  });

  it("setGeneration marks the tailor origin", () => {
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    expect(useWizard.getState().origin).toBe("tailor");
  });

  it("startTailorFrom clears the stale analysis and lands on the job step", () => {
    const s = useWizard.getState();
    s.setJobText("old job text");
    s.setAnswer("q1", "x");
    s.setKeywordSkipped("Rust", true);
    s.setAnalysis({ profile: sampleGeneration.resume, job: sampleJob, gaps: [], questions: [] });
    s.setResumeSource("old", "cv.pdf", true);
    useWizard.setState({ track: "build", step: "editor" });
    useWizard.getState().startTailorFrom("Ada Lovelace\n- built things");
    const now = useWizard.getState();
    expect(now.resumeText).toBe("Ada Lovelace\n- built things");
    expect(now.fileName).toBe("");
    expect(now.usedOcr).toBe(false);
    expect(now.analysis).toBeNull();
    expect(now.answers).toEqual({});
    expect(now.skippedKeywords).toEqual([]);
    expect(now.jobText).toBe("old job text");
    expect(now.track).toBe("tailor");
    expect(now.step).toBe("job");
    useWizard.getState().startTailorFrom("again", "new job posting");
    expect(useWizard.getState().jobText).toBe("new job posting");
  });

  it("reset restores the tailor track and a null origin", () => {
    useWizard.setState({ track: "build", origin: "build", step: "review" });
    useWizard.getState().reset();
    const s = useWizard.getState();
    expect([s.track, s.origin, s.step]).toEqual(["tailor", null, "resume"]);
  });

  it("loads state saved before tracks existed as tailor with a null origin", async () => {
    window.localStorage.setItem(
      STORAGE_KEYS.wizard,
      JSON.stringify({ state: { step: "job", resumeText: "legacy" }, version: 0 }),
    );
    await useWizard.persist.rehydrate();
    const s = useWizard.getState();
    expect(s.track).toBe("tailor");
    expect(s.origin).toBeNull();
    expect(s.step).toBe("job");
    expect(s.resumeText).toBe("legacy");
  });

  it("accepts a persisted build step and falls back on garbage", async () => {
    window.localStorage.setItem(
      STORAGE_KEYS.wizard,
      JSON.stringify({ state: { step: "review", track: "build", origin: "build" }, version: 0 }),
    );
    await useWizard.persist.rehydrate();
    expect(useWizard.getState().step).toBe("review");
    expect(useWizard.getState().track).toBe("build");
    window.localStorage.setItem(
      STORAGE_KEYS.wizard,
      JSON.stringify({ state: { step: "nope", track: 3, origin: "x" }, version: 0 }),
    );
    await useWizard.persist.rehydrate();
    const s = useWizard.getState();
    expect([s.step, s.track, s.origin]).toEqual(["resume", "tailor", null]);
  });
});
