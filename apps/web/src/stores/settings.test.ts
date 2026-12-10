import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "@/lib/storage.ts";
import { useSettings } from "./settings.ts";

beforeEach(() => {
  useSettings.getState().resetAll();
});

describe("settings store key handling", () => {
  it("keeps the key in sessionStorage only by default", () => {
    useSettings.getState().setApiKey("sk-test-12345678");
    expect(window.sessionStorage.getItem(STORAGE_KEYS.apiKey)).toBe("sk-test-12345678");
    expect(window.localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.settings) ?? "").not.toContain("sk-test");
  });

  it("copies the key to localStorage when remember is enabled and removes it when disabled", () => {
    const s = useSettings.getState();
    s.setApiKey("sk-test-12345678");
    s.setRemember(true);
    expect(window.localStorage.getItem(STORAGE_KEYS.apiKey)).toBe("sk-test-12345678");
    useSettings.getState().setRemember(false);
    expect(window.localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
  });

  it("resetAll wipes the key everywhere", () => {
    const s = useSettings.getState();
    s.setRemember(true);
    s.setApiKey("sk-test-12345678");
    useSettings.getState().resetAll();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
    expect(useSettings.getState().apiKey).toBe("");
  });
});
