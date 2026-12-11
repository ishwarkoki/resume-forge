import { PROVIDERS, type ProviderId } from "./providers.ts";

export type LlmErrorKind =
  | "auth"
  | "not_found"
  | "rate_limit"
  | "too_large"
  | "server"
  | "network"
  | "http"
  | "invalid_output";

export interface LlmErrorExtra {
  /** Seconds the provider asked us to wait (Retry-After or a retry delay in the body). */
  retryAfterSec?: number | undefined;
  provider?: ProviderId | undefined;
}

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status: number | undefined;
  readonly retryAfterSec: number | undefined;
  readonly provider: ProviderId | undefined;

  constructor(message: string, kind: LlmErrorKind, status?: number, extra: LlmErrorExtra = {}) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
    this.status = status;
    this.retryAfterSec = extra.retryAfterSec;
    this.provider = extra.provider;
  }

  /** Short, user-facing explanation with a next step. */
  get userMessage(): string {
    const info = this.provider ? PROVIDERS[this.provider] : undefined;
    switch (this.kind) {
      case "auth":
        return "The provider rejected your API key. Check that you pasted the whole key for the selected provider, then try again.";
      case "not_found":
        return info
          ? `The provider does not know that model (404). Clear the Model field to use the default (${info.defaultModel}), or type a model id from ${info.label}'s model list.`
          : "The provider does not know that model (404). Clear the Model field to use the default.";
      case "rate_limit": {
        const wait = this.retryAfterSec
          ? `Wait about ${Math.ceil(this.retryAfterSec)} seconds and try again`
          : "Wait a minute and try again";
        return `Rate limit reached (free tiers allow only a few requests per minute and per day). ${wait}, or switch provider or model.`;
      }
      case "too_large":
        return "The request is larger than this plan allows per minute. Shorten the resume or job text, wait a minute, or pick a model or provider with a higher limit.";
      case "server":
        return "The provider is overloaded or having problems right now. Wait a moment and try again, or switch provider.";
      case "network":
        return "Could not reach the provider. Check your connection, VPN or ad blocker, then try again.";
      case "invalid_output":
        return "The model returned something unusable. Try again or pick a stronger model.";
      default:
        return `The provider returned an error (${this.status ?? "unknown"}).`;
    }
  }
}
