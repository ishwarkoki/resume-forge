import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROVIDER,
  isRetiredModel,
  normalizeStoredModel,
  PROVIDER_LIST,
  PROVIDERS,
  resolveModel,
} from "./providers.ts";

describe("providers", () => {
  it("defaults to Groq with gpt-oss-120b and lists it first", () => {
    expect(DEFAULT_PROVIDER).toBe("groq");
    expect(PROVIDERS.groq.defaultModel).toBe("openai/gpt-oss-120b");
    expect(PROVIDER_LIST[0]?.id).toBe("groq");
  });

  it("every provider has a non-empty default model that resolves for an empty field", () => {
    for (const p of PROVIDER_LIST) {
      expect(p.defaultModel).not.toBe("");
      expect(resolveModel(p.id, "")).toBe(p.defaultModel);
      expect(resolveModel(p.id, undefined)).toBe(p.defaultModel);
      expect(resolveModel(p.id, " custom ")).toBe("custom");
    }
  });

  it("no provider default is a retired model", () => {
    for (const p of PROVIDER_LIST) expect(isRetiredModel(p.id, p.defaultModel)).toBe(false);
  });
});

describe("normalizeStoredModel", () => {
  it.each(["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro", "gemini-1.5-flash"])(
    "drops retired Gemini id %s",
    (m) => {
      expect(normalizeStoredModel("gemini", m)).toBe("");
    },
  );
  it("keeps current ids and other providers' ids", () => {
    expect(normalizeStoredModel("gemini", "gemini-3.8-flash")).toBe("gemini-3.8-flash");
    expect(normalizeStoredModel("gemini", "gemini-2.5-flash-lite")).toBe("gemini-2.5-flash-lite");
    expect(normalizeStoredModel("groq", "gemini-2.5-flash")).toBe("gemini-2.5-flash");
    expect(normalizeStoredModel("groq", "")).toBe("");
  });
});
