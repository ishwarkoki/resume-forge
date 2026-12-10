import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadText, safeFilename } from "./download.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("safeFilename", () => {
  it("strips unsafe characters and spaces", () => {
    expect(safeFilename("Ada B. Lovelace / CV?")).toBe("Ada_B._Lovelace_CV");
  });
  it("uses the fallback for empty names", () => {
    expect(safeFilename("  ***  ", "resume")).toBe("resume");
  });
});

describe("downloadText", () => {
  it("creates a blob URL and clicks a download anchor", () => {
    const create = vi.fn(() => "blob:mock");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    downloadText("a.tex", "\\documentclass{article}", "application/x-tex");
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
