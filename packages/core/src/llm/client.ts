import type { z } from "zod";
import { LlmError } from "./errors.ts";
import { extractJson } from "./json.ts";
import { PROVIDERS, type ProviderId } from "./providers.ts";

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

async function postJson(
  cfg: LlmConfig,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  const f = cfg.fetch ?? fetch;
  let res: Response;
  try {
    res = await f(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: cfg.signal ?? null,
    });
  } catch (e) {
    throw new LlmError((e as Error).message, "network");
  }
  const text = await res.text();
  if (!res.ok) {
    const kind =
      res.status === 401 || res.status === 403
        ? "auth"
        : res.status === 429
          ? "rate_limit"
          : "http";
    throw new LlmError(`${res.status}: ${text.slice(0, 300)}`, kind, res.status);
  }
  return JSON.parse(text);
}

/** Raw text completion for any supported provider. */
export async function completeText(cfg: LlmConfig, system: string, user: string): Promise<string> {
  const custom = cfg.model?.trim();
  const model =
    custom === undefined || custom === "" ? PROVIDERS[cfg.provider].defaultModel : custom;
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
      if (!url) throw new LlmError(`Unsupported provider ${cfg.provider}`, "http");
      const body: Record<string, unknown> = {
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      };
      if (cfg.provider !== "openrouter") body.response_format = { type: "json_object" };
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
