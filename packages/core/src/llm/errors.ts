export type LlmErrorKind = "auth" | "rate_limit" | "network" | "http" | "invalid_output";

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status: number | undefined;

  constructor(message: string, kind: LlmErrorKind, status?: number) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
    this.status = status;
  }

  /** Short, user-facing explanation. */
  get userMessage(): string {
    switch (this.kind) {
      case "auth":
        return "The provider rejected your API key. Check it and try again.";
      case "rate_limit":
        return "Rate limit reached. Wait a minute or switch provider.";
      case "network":
        return "Could not reach the provider. Check your connection.";
      case "invalid_output":
        return "The model returned something unusable. Try again or pick a stronger model.";
      default:
        return `The provider returned an error (${this.status ?? "unknown"}).`;
    }
  }
}
