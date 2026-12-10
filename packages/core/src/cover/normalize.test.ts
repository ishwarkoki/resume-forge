import { describe, expect, it } from "vitest";
import { CoverLetterSchema } from "../schema/resume.ts";
import { normalizeCoverLetter } from "./normalize.ts";

const make = (over: Record<string, unknown>) =>
  CoverLetterSchema.parse({ salutation: "Dear Pat,", closing: "Sincerely,", ...over });

describe("normalizeCoverLetter", () => {
  it("leaves a clean letter alone", () => {
    const l = make({ paragraphs: ["First.", "Second."] });
    expect(normalizeCoverLetter(l, "Iswar Kokkili")).toEqual(l);
  });

  it("removes a sign-off and a differently spelled name written into the body", () => {
    const l = make({
      paragraphs: [
        "I would love to join Acme.",
        "Thank you for your time.",
        "Sincerely,",
        "Ishwar Kokkili",
      ],
    });
    const out = normalizeCoverLetter(l, "iswar kokkili");
    expect(out.paragraphs).toEqual(["I would love to join Acme.", "Thank you for your time."]);
    expect(out.closing).toBe("Sincerely,");
  });

  it("handles the sign-off inside the last paragraph and on a single line", () => {
    const a = normalizeCoverLetter(
      make({
        paragraphs: ["Body text here.\n\nBest regards,\nIswar Kokkili"],
        closing: "Best regards,",
      }),
      "Iswar Kokkili",
    );
    expect(a.paragraphs).toEqual(["Body text here."]);
    expect(a.closing).toBe("Best regards,");
    const b = normalizeCoverLetter(
      make({ paragraphs: ["Body.", "Sincerely, Iswar Kokkili"] }),
      "Iswar Kokkili",
    );
    expect(b.paragraphs).toEqual(["Body."]);
  });

  it("strips a name from `closing` and keeps only the phrase", () => {
    const out = normalizeCoverLetter(
      make({ paragraphs: ["Body."], closing: "Warm regards,\nIswar Kokkili" }),
      "Iswar Kokkili",
    );
    expect(out.closing).toBe("Warm regards,");
    expect(
      normalizeCoverLetter(
        make({ paragraphs: ["B."], closing: "Sincerely, Iswar Kokkili" }),
        "Iswar Kokkili",
      ).closing,
    ).toBe("Sincerely,");
  });

  it("removes a repeated salutation at the top", () => {
    const out = normalizeCoverLetter(make({ paragraphs: ["Dear Pat,", "Real body."] }), "Iswar");
    expect(out.paragraphs).toEqual(["Real body."]);
  });

  it("never eats real body sentences", () => {
    const l = make({
      paragraphs: ["I led a team of five.", "Thank you for considering my application."],
    });
    expect(normalizeCoverLetter(l, "Iswar Kokkili").paragraphs).toEqual(l.paragraphs);
  });

  it("falls back to a default closing when none exists", () => {
    expect(normalizeCoverLetter(make({ paragraphs: ["B."], closing: "" }), "X Y").closing).toBe(
      "Sincerely,",
    );
  });
});
