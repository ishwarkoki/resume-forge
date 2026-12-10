import { z } from "zod";

export const ProviderIdSchema = z.enum(["gemini", "groq", "openrouter", "anthropic", "openai"]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export interface ProviderInfo {
  readonly id: ProviderId;
  readonly label: string;
  readonly defaultModel: string;
  readonly free: boolean;
  readonly keyUrl: string;
}

export const PROVIDERS: Readonly<Record<ProviderId, ProviderInfo>> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    free: true,
    keyUrl: "https://aistudio.google.com/apikey",
  },
  groq: {
    id: "groq",
    label: "Groq",
    defaultModel: "llama-3.3-70b-versatile",
    free: true,
    keyUrl: "https://console.groq.com/keys",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    free: true,
    keyUrl: "https://openrouter.ai/keys",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude",
    defaultModel: "claude-sonnet-5-5",
    free: false,
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4.1-mini",
    free: false,
    keyUrl: "https://platform.openai.com/api-keys",
  },
};

export const PROVIDER_LIST: readonly ProviderInfo[] = Object.values(PROVIDERS);
