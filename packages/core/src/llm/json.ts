import { LlmError } from "./errors.ts";

/** Pull the first JSON object out of model text (handles code fences and chatter). */
export function extractJson(text: string): unknown {
  const s = text.replace(/```(?:json)?/gi, "");
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new LlmError("No JSON object in model output", "invalid_output");
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch (e) {
    throw new LlmError(`Malformed JSON: ${(e as Error).message}`, "invalid_output");
  }
}
