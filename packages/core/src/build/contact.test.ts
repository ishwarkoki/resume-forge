import { describe, expect, it } from "vitest";
import { findContact, manualResume } from "./contact.ts";

describe("findContact", () => {
  it("finds literal email, phone and links", () => {
    const c = findContact(
      "Jane\njane.r@example.com | (512) 555-0142\nhttps://www.linkedin.com/in/janer, github.com/janer.\nsite: https://jane.dev/",
    );
    expect(c.email).toBe("jane.r@example.com");
    expect(c.phone).toBe("(512) 555-0142");
    expect(c.links).toEqual([
      { label: "LinkedIn", url: "https://www.linkedin.com/in/janer" },
      { label: "GitHub", url: "github.com/janer" },
      { label: "jane.dev", url: "https://jane.dev/" },
    ]);
  });
  it("finds nothing in notes without contact details and never guesses", () => {
    const c = findContact("I worked at a cafe in 2023 and know Python. Reach me via my github");
    expect(c).toEqual({ email: "", phone: "", links: [] });
  });
  it("does not read an email as a link or a year as a phone", () => {
    const c = findContact("mail me: a@b.co, 2022 2023 2024");
    expect(c.email).toBe("a@b.co");
    expect(c.links).toEqual([]);
    expect(c.phone).toBe("");
  });
  it("dedupes repeated links", () => {
    const c = findContact("github.com/x and https://github.com/x/");
    expect(c.links).toHaveLength(1);
  });
  it("accepts an international phone", () => {
    expect(findContact("call +1 512-555-0142 please").phone).toBe("+1 512-555-0142");
  });
});

describe("manualResume", () => {
  it("is blank except for found contact details", () => {
    const r = manualResume("x@y.com 512-555-0142");
    expect(r.basics.email).toBe("x@y.com");
    expect(r.basics.phone).toBe("512-555-0142");
    expect(r.basics.name).toBe("");
    expect(r.experience).toEqual([]);
    expect(r.summary).toBe("");
  });
});
