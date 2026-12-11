import { describe, expect, it } from "vitest";
import { PersistedSettingsSchema } from "./settings.ts";

describe("PersistedSettingsSchema", () => {
  it("falls back to Groq and an empty model for junk or missing fields", () => {
    expect(PersistedSettingsSchema.parse({ provider: "nope", model: 3 })).toMatchObject({
      provider: "groq",
      model: "",
    });
    expect(PersistedSettingsSchema.parse({})).toMatchObject({ provider: "groq", model: "" });
  });
  it("keeps a valid saved provider", () => {
    expect(PersistedSettingsSchema.parse({ provider: "gemini", model: "x" }).provider).toBe(
      "gemini",
    );
  });
});
