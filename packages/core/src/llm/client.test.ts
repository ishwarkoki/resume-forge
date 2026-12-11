import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { completeJson, parseRetryAfter, type LlmConfig } from "./client.ts";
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
    [404, "not_found"],
    [413, "too_large"],
    [500, "server"],
    [418, "http"],
  ])("maps HTTP %i to %s", async (status, kind) => {
    // A long Retry-After skips automatic waiting, so the mapping is tested directly.
    const f = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response("{}", { status, headers: { "retry-after": "120" } })),
      );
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

const groqCfg = (fetchImpl: typeof fetch, model?: string): LlmConfig => ({
  provider: "groq",
  apiKey: "k",
  fetch: fetchImpl,
  model,
});
const chat = (content: string): Response => reply({ choices: [{ message: { content } }] });

describe("default model resolution", () => {
  it("sends the provider default when the model is empty or blank", async () => {
    for (const model of [undefined, "", "   "]) {
      const f = vi.fn().mockResolvedValue(chat('{"ok":true}'));
      await completeJson(groqCfg(f, model), { schema: Schema, system: "s", user: "u" });
      const [url, init] = f.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      expect(body.model).toBe("openai/gpt-oss-120b");
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.reasoning_effort).toBe("low");
    }
  });

  it("uses a custom model as typed and skips gpt-oss options for other models", async () => {
    const f = vi.fn().mockResolvedValue(chat('{"ok":true}'));
    await completeJson(groqCfg(f, " llama-3.3-70b-versatile "), {
      schema: Schema,
      system: "s",
      user: "u",
    });
    const body = JSON.parse((f.mock.calls[0] as [string, RequestInit])[1].body as string) as Record<
      string,
      unknown
    >;
    expect(body.model).toBe("llama-3.3-70b-versatile");
    expect(body.reasoning_effort).toBeUndefined();
  });

  it("calls the current Gemini default model id", async () => {
    const f = vi.fn().mockResolvedValue(gemini('{"ok":true}'));
    await completeJson(cfg(f), { schema: Schema, system: "s", user: "u" });
    expect((f.mock.calls[0] as [string])[0]).toContain(
      "/models/gemini-3.5-flash-lite:generateContent",
    );
  });
});

describe("error messages", () => {
  it("suggests the default model on 404", () => {
    const e = new LlmError("404", "not_found", 404, { provider: "gemini" });
    expect(e.userMessage).toContain("gemini-3.5-flash-lite");
  });
  it("tells the user how long to wait on 429", () => {
    const e = new LlmError("429", "rate_limit", 429, { retryAfterSec: 31.2 });
    expect(e.userMessage).toContain("32 seconds");
    expect(new LlmError("429", "rate_limit", 429).userMessage).toContain("a minute");
  });
  it("covers auth, server, network and size errors", () => {
    expect(new LlmError("x", "auth", 401).userMessage).toContain("API key");
    expect(new LlmError("x", "server", 503).userMessage).toContain("overloaded");
    expect(new LlmError("x", "network").userMessage).toContain("Could not reach");
    expect(new LlmError("x", "too_large", 413).userMessage).toContain("larger");
  });
});

describe("retry with backoff", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const run = (f: typeof fetch) =>
    completeJson(groqCfg(f), { schema: Schema, system: "s", user: "u" });

  it("honours Retry-After on 429, then succeeds", async () => {
    vi.useFakeTimers();
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "3" } }))
      .mockResolvedValueOnce(chat('{"ok":true}'));
    const p = run(f);
    await vi.advanceTimersByTimeAsync(2900);
    expect(f).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("backs off exponentially on 503 and gives up after the bounded retries", async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockImplementation(() => Promise.resolve(reply({ e: 1 }, 503)));
    const p = run(f);
    const assertion = expect(p).rejects.toMatchObject({ kind: "server", status: 503 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(f).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4000);
    await assertion;
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("does not wait when the provider asks for a long delay", async () => {
    const f = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response("{}", { status: 429, headers: { "retry-after": "120" } })),
      );
    await expect(run(f)).rejects.toMatchObject({ kind: "rate_limit", retryAfterSec: 120 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("reads Gemini's retryDelay from the body and never retries 401", async () => {
    expect(parseRetryAfter(new Headers(), '{"retryDelay": "33s"}')).toBe(33);
    expect(parseRetryAfter(new Headers(), "nothing")).toBeUndefined();
    const f = vi.fn().mockImplementation(() => Promise.resolve(reply({}, 401)));
    await expect(run(f)).rejects.toMatchObject({ kind: "auth" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when aborted", async () => {
    const ctl = new AbortController();
    const f = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response("{}", { status: 429, headers: { "retry-after": "5" } })),
      );
    const p = completeJson(
      { ...groqCfg(f), signal: ctl.signal },
      {
        schema: Schema,
        system: "s",
        user: "u",
      },
    );
    const assertion = expect(p).rejects.toMatchObject({ name: "AbortError" });
    await Promise.resolve();
    ctl.abort();
    await assertion;
  });
});
