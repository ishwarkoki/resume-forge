import { describe, expect, it } from "vitest";
import { contactItems, simplifyDeep, simplifyForPdf } from "./text.ts";

describe("simplifyForPdf", () => {
  it("keeps Latin-1 and common typography", () => {
    expect(simplifyForPdf("José “quoted” – dash • dot").lost).toEqual([]);
    expect(simplifyForPdf("José").text).toBe("José");
  });
  it("rewrites symbols the built-in fonts lack", () => {
    expect(simplifyForPdf("A → B ≥ C").text).toBe("A -> B >= C");
    expect(simplifyForPdf("a\u00a0b").text).toBe("a b");
  });
  it("reports characters it must drop", () => {
    const r = simplifyForPdf("名前 Ada");
    expect(r.text.trim()).toBe("Ada");
    expect(r.lost).toEqual(["名", "前"]);
  });
  it("walks nested structures", () => {
    const r = simplifyDeep({ a: ["x → y"], n: 3 });
    expect(r.value).toEqual({ a: ["x -> y"], n: 3 });
  });
});

describe("contactItems", () => {
  it("links email and urls, skips blanks", () => {
    const items = contactItems({
      name: "A",
      email: "a@b.co",
      phone: "",
      location: "Paris",
      links: [{ label: "GH", url: "github.com/a" }],
    });
    expect(items).toEqual([
      { text: "a@b.co", href: "mailto:a@b.co" },
      { text: "Paris" },
      { text: "github.com/a", href: "https://github.com/a" },
    ]);
  });
});
