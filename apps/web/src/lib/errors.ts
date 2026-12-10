import { LlmError } from "@resume-forge/core";

/** Maps any thrown value to a calm, actionable sentence. */
export function friendlyError(e: unknown): string {
  if (e instanceof LlmError) return e.userMessage;
  if (e instanceof DOMException && e.name === "AbortError") return "The request was cancelled.";
  if (e instanceof Error) return `Something went wrong: ${e.message}`;
  return "Something went wrong. Please try again.";
}
