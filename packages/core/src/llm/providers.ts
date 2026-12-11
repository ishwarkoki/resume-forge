import { z } from "zod";

export const ProviderIdSchema = z.enum(["groq", "gemini", "openrouter", "anthropic", "openai"]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

/** The provider new users start with: free, fast, and works from a browser. */
export const DEFAULT_PROVIDER: ProviderId = "groq";

export interface ProviderInfo {
  readonly id: ProviderId;
  readonly label: string;
  /** Used whenever the Model field is empty. */
  readonly defaultModel: string;
  readonly free: boolean;
  readonly keyUrl: string;
  /** One honest sentence about limits, shown next to the provider picker. */
  readonly limits: string;
  /** True when the free tier is known to be tight enough to need extra care. */
  readonly strictFreeTier: boolean;
}

// Model ids and limits checked against the providers' own docs on 2026-12-11.
export const PROVIDERS: Readonly<Record<ProviderId, ProviderInfo>> = {
  groq: {
    id: "groq",
    label: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    free: true,
    keyUrl: "https://console.groq.com/keys",
    limits:
      "Recommended. Free plan, no card. Limits are per minute and per day (about 30 requests per minute and 8K tokens per minute for gpt-oss-120b); if you hit one, wait a minute.",
    strictFreeTier: false,
  },
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    free: true,
    keyUrl: "https://aistudio.google.com/apikey",
    limits:
      "Free tier has tight per-minute and per-day request limits that Google changes often, and old model ids (gemini-2.5-*, gemini-2.0-*) are retired. Expect 429 rate-limit errors; prefer Groq.",
    strictFreeTier: true,
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    defaultModel: "openrouter/free",
    free: true,
    keyUrl: "https://openrouter.ai/keys",
    limits:
      "Free models allow 20 requests per minute and 50 per day (1000 per day after buying 10 credits). The default picks any available free model, so quality varies.",
    strictFreeTier: true,
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude",
    defaultModel: "claude-sonnet-5-5",
    free: false,
    keyUrl: "https://console.anthropic.com/settings/keys",
    limits: "Paid. A tailored resume and letter typically costs a few cents.",
    strictFreeTier: false,
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4.1-mini",
    free: false,
    keyUrl: "https://platform.openai.com/api-keys",
    limits: "Paid. Costs a few cents per run with the default model.",
    strictFreeTier: false,
  },
};

export const PROVIDER_LIST: readonly ProviderInfo[] = Object.values(PROVIDERS);

/** Model ids the providers have shut down or auto-redirect; saved settings that name one fall back to the default. */
const RETIRED_MODELS: Readonly<Partial<Record<ProviderId, readonly RegExp[]>>> = {
  gemini: [
    /^gemini-1\./,
    /^gemini-2\.0-/,
    /^gemini-2\.5-(?!flash-lite$)/,
    /^gemini-3-pro-preview$/,
    /^gemini-3\.1-flash-lite-preview$/,
  ],
};

export function isRetiredModel(provider: ProviderId, model: string): boolean {
  const m = model.trim();
  return RETIRED_MODELS[provider]?.some((re) => re.test(m)) ?? false;
}

/** The model to call: the user's choice, or the provider default when empty. */
export function resolveModel(provider: ProviderId, model?: string): string {
  const custom = model?.trim();
  return custom === undefined || custom === "" ? PROVIDERS[provider].defaultModel : custom;
}

/** For saved settings: blank out a model id that is known to be retired so the default is used. */
export function normalizeStoredModel(provider: ProviderId, model: string): string {
  return isRetiredModel(provider, model) ? "" : model.trim();
}
