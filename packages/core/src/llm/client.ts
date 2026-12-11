import type { z } from "zod";
import { LlmError, type LlmErrorKind } from "./errors.ts";
import { extractJson } from "./json.ts";
import { resolveModel, type ProviderId } from "./providers.ts";

export interface LlmConfig {
  provider: ProviderId;
  apiKey: string;
  /** Falls back to the provider default. */
  model?: string | undefined;
  /** Injectable for tests. */
  fetch?: typeof fetch | undefined;
  signal?: AbortSignal | undefined;
}

export interface JsonRequest<S extends z.ZodType> {
  schema: S;
  system: string;
  user: string;
}

const OPENAI_COMPAT: Partial<Record<ProviderId, string>> = {
  openai: "https://api.openai.com/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};

/** Longest we will wait (in seconds) before retrying a 429/503 automatically. */
export const MAX_AUTO_WAIT_SEC = 20;
/** Retries after the first attempt for 429/503. */
export const MAX_HTTP_RETRIES = 2;

/** Seconds to wait, from a Retry-After header or a Gemini-style "retryDelay": "33s" in the body. */
export function parseRetryAfter(headers: Headers, body: string): number | undefined {
  const h = headers.get("retry-after");
  if (h !== null) {
    const n = Number(h);
    if (Number.isFinite(n) && n >= 0) return n;
    const date = Date.parse(h);
    if (!Number.isNaN(date)) return Math.max(0, (date - Date.now()) / 1000);
  }
  const m = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(body);
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

function statusKind(status: number): LlmErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "not_found";
  if (status === 413) return "too_large";
  if (status === 429) return "rate_limit";
  if (status >= 500) return "server";
  return "http";
}

function sleep(ms: number, signal: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function postJson(
  cfg: LlmConfig,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  const f = cfg.fetch ?? fetch;
  const signal = cfg.signal ?? null;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await f(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      throw new LlmError((e as Error).message, "network", undefined, { provider: cfg.provider });
    }
    const text = await res.text();
    if (res.ok) return JSON.parse(text);

    const retryAfterSec = parseRetryAfter(res.headers, text);
    const retryable = res.status === 429 || res.status === 503;
    const waitSec = retryAfterSec ?? 2 ** (attempt + 1);
    if (retryable && attempt < MAX_HTTP_RETRIES && waitSec <= MAX_AUTO_WAIT_SEC) {
      await sleep(Math.max(waitSec, 0.5) * 1000, signal);
      continue;
    }
    throw new LlmError(`${res.status}: ${text.slice(0, 300)}`, statusKind(res.status), res.status, {
      retryAfterSec,
      provider: cfg.provider,
    });
  }
}

/** Raw text completion for any supported provider. */
export async function completeText(cfg: LlmConfig, system: string, user: string): Promise<string> {
  const model = resolveModel(cfg.provider, cfg.model);
  switch (cfg.provider) {
    case "anthropic": {
      const j = (await postJson(
        cfg,
        "https://api.anthropic.com/v1/messages",
        {
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        { model, max_tokens: 8000, system, messages: [{ role: "user", content: user }] },
      )) as { content: { text?: string }[] };
      return j.content.map((c) => c.text ?? "").join("");
    }
    case "gemini": {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const j = (await postJson(
        cfg,
        url,
        { "x-goog-api-key": cfg.apiKey },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json" },
        },
      )) as { candidates: { content: { parts: { text?: string }[] } }[] };
      return j.candidates[0]?.content.parts.map((p) => p.text ?? "").join("") ?? "";
    }
    default: {
      const url = OPENAI_COMPAT[cfg.provider];
      if (!url)
        throw new LlmError(`Unsupported provider ${cfg.provider}`, "http", undefined, {
          provider: cfg.provider,
        });
      const body: Record<string, unknown> = {
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      };
      if (cfg.provider !== "openrouter") body.response_format = { type: "json_object" };
      // gpt-oss models reason before answering; low effort keeps us inside free per-minute token caps.
      if (cfg.provider === "groq" && model.startsWith("openai/gpt-oss")) {
        body.reasoning_effort = "low";
      }
      const j = (await postJson(cfg, url, { authorization: `Bearer ${cfg.apiKey}` }, body)) as {
        choices: { message: { content: string } }[];
      };
      return j.choices[0]?.message.content ?? "";
    }
  }
}

/** Ask for JSON, validate with Zod, retry once feeding the validation error back. */
export async function completeJson<S extends z.ZodType>(
  cfg: LlmConfig,
  req: JsonRequest<S>,
): Promise<z.infer<S>> {
  let user = req.user;
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await completeText(cfg, req.system, user);
    try {
      const parsed = req.schema.safeParse(extractJson(text));
      if (parsed.success) return parsed.data;
      lastError = parsed.error.message;
    } catch (e) {
      if (!(e instanceof LlmError)) throw e;
      lastError = e.message;
    }
    user = `${req.user}\n\nYour previous reply was invalid (${lastError.slice(0, 400)}). Return ONLY valid JSON matching the schema.`;
  }
  throw new LlmError(`Invalid model output: ${lastError.slice(0, 200)}`, "invalid_output");
}
