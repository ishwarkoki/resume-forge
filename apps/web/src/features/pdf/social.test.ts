import { describe, expect, it } from "vitest";
import { compactWidth, contactOverflows, contactParts, inferSocial } from "./social.ts";

describe("inferSocial", () => {
  it("reads usernames from common profile links", () => {
    expect(inferSocial("https://github.com/iswar-k/resume-forge")).toMatchObject({
      kind: "github",
      label: "iswar-k",
    });
    expect(inferSocial("linkedin.com/in/iswar-kokkili/")).toMatchObject({
      kind: "linkedin",
      label: "iswar-kokkili",
      href: "https://linkedin.com/in/iswar-kokkili/",
    });
    expect(inferSocial("https://www.x.com/iswar")).toMatchObject({ kind: "x", label: "@iswar" });
    expect(inferSocial("twitter.com/@iswar")).toMatchObject({ kind: "x", label: "@iswar" });
    expect(inferSocial("iswar.github.io")).toMatchObject({ kind: "github", label: "iswar" });
  });
  it("shows other sites as a short host and path, and ignores blanks", () => {
    expect(inferSocial("https://www.kaggle.com/iswar")).toMatchObject({
      kind: "web",
      label: "kaggle.com/iswar",
    });
    expect(inferSocial("https://iswar.dev/")).toMatchObject({ kind: "web", label: "iswar.dev" });
    expect(inferSocial("   ")).toBeNull();
  });
  it("never produces a script link", () => {
    expect(inferSocial("javascript:alert(1)")?.href.startsWith("https://")).toBe(true);
  });
});

describe("contactParts", () => {
  it("separates plain text from socials and keeps text-only links as text", () => {
    const parts = contactParts({
      name: "A",
      email: "a@b.co",
      phone: "",
      location: "Paris",
      links: [
        { label: "GitHub", url: "github.com/a" },
        { label: "Portfolio", url: "" },
      ],
    });
    expect(parts.plain.map((p) => p.text)).toEqual(["a@b.co", "Paris", "Portfolio"]);
    expect(parts.socials).toHaveLength(1);
  });
});

describe("contactOverflows", () => {
  it("is false for a short line and true for a long one", () => {
    expect(contactOverflows(["a@b.co", "555-0100", "London"], 10, "  |  ", 530)).toBe(false);
    expect(
      contactOverflows(
        [
          "iswar.kokkili@example.com",
          "+44 7700 900123",
          "London, United Kingdom",
          "https://www.linkedin.com/in/iswar-kokkili",
          "https://github.com/iswar-kokkili",
        ],
        10,
        "  |  ",
        530,
      ),
    ).toBe(true);
  });
});

describe("compactWidth", () => {
  it("fits the usual details plus three usernames in a resume header but not in a cover letter", () => {
    const parts = contactParts({
      name: "A",
      email: "iswar.kokkili@accenture.com",
      phone: "+91 98765 43210",
      location: "Hyderabad, India",
      links: [
        { label: "", url: "https://www.linkedin.com/in/iswar-kokkili-5b2a91/" },
        { label: "", url: "https://github.com/iswar-kokkili" },
        { label: "", url: "https://iswarkokkili.dev" },
      ],
    });
    // Resume pages have ~532pt of text width; cover letters ~484pt.
    expect(compactWidth(parts, 10)).toBeGreaterThan(484);
    expect(
      compactWidth(
        contactParts({
          ...{ name: "A", email: "a@b.co", phone: "", location: "Paris" },
          links: [{ label: "", url: "github.com/a" }],
        }),
        10,
      ),
    ).toBeLessThan(484);
  });
});
