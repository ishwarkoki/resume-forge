import { useMutation } from "@tanstack/react-query";
import {
  collectTightenTargets,
  completeJson,
  TightenResponseSchema,
  tightenPrompt,
  vetTightenEdits,
  type VettedEdit,
} from "@resume-forge/core";
import { getCfg } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { useWizard } from "@/stores/wizard.ts";

export interface TightenResult {
  /** Edits that are shorter and provably keep every number, tool and name. */
  suggestions: VettedEdit[];
  /** Model suggestions thrown away because they changed or added a fact (or were not shorter). */
  dropped: number;
  /** How many lines were sent. */
  total: number;
}

/** Asks the model to shorten lines, then keeps only edits that pass the fact check. */
export function useTighten() {
  return useMutation<TightenResult>({
    mutationFn: async () => {
      const { resume, job } = useWizard.getState();
      if (!resume) throw new Error("Generate your documents first.");
      const targets = collectTightenTargets(resume);
      if (targets.length === 0) return { suggestions: [], dropped: 0, total: 0 };
      const { system, user } = tightenPrompt(targets, job);
      const res = await completeJson(getCfg(), {
        schema: TightenResponseSchema,
        system,
        user,
      });
      const { accepted, dropped } = vetTightenEdits(targets, res.edits);
      return { suggestions: accepted, dropped, total: targets.length };
    },
  });
}
