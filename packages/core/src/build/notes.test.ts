import { describe, expect, it } from "vitest";
import { NotesExtractionSchema } from "./types.ts";
import { EXTRACT_NOTES_SYSTEM, NOTES_MAX_CHARS, extractNotesPrompt } from "./notes.ts";

describe("extractNotesPrompt", () => {
  it("starts with the marker sentence and avoids other prompts' markers", () => {
    expect(EXTRACT_NOTES_SYSTEM.startsWith("You turn a person's own notes into resume data.")).toBe(
      true,
    );
    for (const bad of ["resume strategist", "reword ONE line", "ONE resume bullet"]) {
      expect(EXTRACT_NOTES_SYSTEM).not.toContain(bad);
    }
    expect(EXTRACT_NOTES_SYSTEM).toContain("AS WRITTEN");
  });
  it("sends notes only without a job", () => {
    const p = extractNotesPrompt("  hello  ");
    expect(p.system).toBe(EXTRACT_NOTES_SYSTEM);
    expect(p.user).toBe("NOTES:\nhello");
    expect(extractNotesPrompt("hi", "   ").user).not.toContain("JOB DESCRIPTION");
  });
  it("adds the job posting and clips long input", () => {
    const p = extractNotesPrompt("n".repeat(NOTES_MAX_CHARS + 500), "Job text");
    expect(p.user).toContain("\n\nJOB DESCRIPTION:\nJob text");
    expect(p.user.indexOf("\n\nJOB")).toBe("NOTES:\n".length + NOTES_MAX_CHARS);
    expect(extractNotesPrompt("x", "j".repeat(50_000)).user.length).toBeLessThan(13_000);
  });
  it("the reply schema parses an empty object", () => {
    const r = NotesExtractionSchema.parse({});
    expect(r.profile.experience).toEqual([]);
    expect(r.job.must_have).toEqual([]);
    expect(r.questions).toEqual([]);
    expect(r.unplaced).toEqual([]);
  });
});
