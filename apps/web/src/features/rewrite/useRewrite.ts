import { useMutation } from "@tanstack/react-query";
import {
  checkFieldRewrite,
  completeJson,
  FieldRewriteSchema,
  JobSchema,
  rewriteFieldPrompt,
  type FieldCandidate,
} from "@resume-forge/core";
import { getCfg } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { useWizard } from "@/stores/wizard.ts";

export type RewriteOutcome =
  | { ok: true; text: string }
  /** The model answered, but the answer changed or added a fact (or broke the format). */
  | { ok: false; reason: string };

interface RewriteInput {
  candidate: FieldCandidate;
  instruction: string;
}

/** Asks the model to reword one summary or bullet, then fact-checks the answer. */
export function useRewrite() {
  return useMutation<RewriteOutcome, Error, RewriteInput>({
    mutationFn: async ({ candidate, instruction }) => {
      const { resume, job } = useWizard.getState();
      if (!resume) throw new Error("Generate your documents first.");
      if (candidate.kind === "fact")
        throw new Error("Only the summary and bullets can be reworded.");
      const { system, user } = rewriteFieldPrompt({
        kind: candidate.kind,
        text: candidate.text,
        resume,
        job: job ?? JobSchema.parse({}),
        ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
      });
      const res = await completeJson(getCfg(), { schema: FieldRewriteSchema, system, user });
      const text = res.text.trim();
      const check = checkFieldRewrite(candidate.text, text, resume);
      return check.ok ? { ok: true, text } : { ok: false, reason: check.reason };
    },
  });
}
