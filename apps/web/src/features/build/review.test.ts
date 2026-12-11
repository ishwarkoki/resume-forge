import { describe, expect, it } from "vitest";
import { sampleExtraction } from "./fixtures.test-util.ts";
import { checkCount, entryOf } from "./review.ts";

const none = { answers: {}, blanks: [], removed: [], dismissed: [] };

describe("entryOf", () => {
  it("maps field and bullet paths to their entry", () => {
    expect(entryOf("experience.2.bullets.1")).toBe("experience.2");
    expect(entryOf("education.0.dates")).toBe("education.0");
    expect(entryOf("skills")).toBe("skills");
    expect(entryOf("certifications.3")).toBe("certifications");
    expect(entryOf("basics.email")).toBe("basics");
  });
});

describe("checkCount", () => {
  const ex = sampleExtraction();
  it("counts open flags and the empty fact we ask about", () => {
    expect(checkCount(ex, none)).toBe(3);
  });
  it("drops dismissed flags", () => {
    expect(checkCount(ex, { ...none, dismissed: ["flag-1", "flag-2"] })).toBe(1);
  });
  it("ignores everything inside a left-out entry", () => {
    expect(checkCount(ex, { ...none, removed: ["experience.0", "projects.0"] })).toBe(0);
  });
  it("ignores a field the user left blank", () => {
    expect(checkCount(ex, { ...none, blanks: ["experience.0.company"] })).toBe(2);
  });
});
