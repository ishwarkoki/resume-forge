import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { completeJson, type LlmConfig } from "./client.ts";
import { LlmError } from "./errors.ts";
import { extractJson } from "./json.ts";

const Schema = z.object({ ok: z.boolean() });

const reply = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });
const gemini = (text: string): Response =>
  reply({ candidates: [{ content: { parts: [{ text }] } }] });
const cfg = (fetchImpl: typeof fetch): LlmConfig => ({
  provider: "gemini",
  apiKey: "k",
  fetch: fetchImpl,
});

describe("extractJson", () => {
  it("strips code fences and chatter", () => {
    expect(extractJson('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it("throws invalid_output when there is no object", () => {
    expect(() => extractJson("nope")).toThrow(LlmError);
  });
});

describe("completeJson", () => {
  it("returns validated data and sends the key in a header, not the URL", async () => {
    const f = vi.fn().mockResolvedValue(gemini('{"ok":true}'));
    await expect(completeJson(cfg(f), { schema: Schema, system: "s", user: "u" })).resolves.toEqual(
      { ok: true },
    );
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("key=");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
  });

  it("retries once with the validation error, then succeeds", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(gemini('{"ok":"yes"}'))
      .mockResolvedValueOnce(gemini('{"ok":true}'));
    await expect(completeJson(cfg(f), { schema: Schema, system: "s", user: "u" })).resolves.toEqual(
      { ok: true },
    );
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("gives up after two invalid replies", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(gemini("garbage")));
    await expect(
      completeJson(cfg(f), { schema: Schema, system: "s", user: "u" }),
    ).rejects.toMatchObject({ kind: "invalid_output" });
  });

  it.each([
    [401, "auth"],
    [429, "rate_limit"],
    [500, "http"],
  ])("maps HTTP %i to %s", async (status, kind) => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(reply({ error: "x" }, status)));
    await expect(
      completeJson(cfg(f), { schema: Schema, system: "s", user: "u" }),
    ).rejects.toMatchObject({ kind });
  });

  it("maps fetch failures to network errors", async () => {
    const f = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(
      completeJson(cfg(f), { schema: Schema, system: "s", user: "u" }),
    ).rejects.toMatchObject({ kind: "network" });
  });
});
