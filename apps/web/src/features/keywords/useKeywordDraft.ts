import { useMutation } from "@tanstack/react-query";
import {
  checkKeywordDraft,
  completeJson,
  draftBlockedReason,
  JobSchema,
  KeywordDraftSchema,
  keywordDraftPrompt,
  listPlacements,
  planEvidenceDraft,
  type DraftTarget,
  type EvidenceItem,
} from "@resume-forge/core";
import { getCfg } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { useWizard } from "@/stores/wizard.ts";

export interface KeywordDraftInput {
  mode: "evidence" | "note";
  keyword: string;
  evidence: readonly EvidenceItem[];
  /** The user's own words (note mode). */
  note: string;
  attested: boolean;
  /** Placement id ("experience.0") the user picked for a note-based bullet. */
  placementId: string;
}

export type KeywordDraftOutcome =
  | {
      ok: true;
      text: string;
      target: DraftTarget;
      /** The line being reworded, or null for a new bullet. */
      original: string | null;
      /** Where it goes, in words. */
      where: string;
    }
  /** The model answered, but the answer failed the truthfulness guard. */
  | { ok: false; reason: string };

/** Asks the model for one bullet, only when the core gate allows it, then runs the guard. */
export function useKeywordDraft() {
  return useMutation<KeywordDraftOutcome, Error, KeywordDraftInput>({
    mutationFn: async (input) => {
      const { resume, job } = useWizard.getState();
      if (!resume) throw new Error("Generate your documents first.");
      const blocked = draftBlockedReason(input);
      if (blocked) throw new Error(blocked);

      let target: DraftTarget;
      let sources: string[];
      let original: string | null = null;
      let context: string;
      let where: string;
      if (input.mode === "evidence") {
        const plan = planEvidenceDraft(resume, input.evidence);
        if (!plan) throw new Error("There is no role or project in your resume to attach this to.");
        ({ target, sources, original, context } = plan);
        where =
          plan.target.kind === "rewrite"
            ? `Reworded bullet under ${context.trim() || "your resume"}`
            : `New bullet under ${context.trim() || "your resume"}`;
      } else {
        const place = listPlacements(resume).find((p) => p.id === input.placementId);
        if (!place) throw new Error("Choose where you did this.");
        target = { kind: "add_bullet", section: place.section, entry: place.entry };
        sources = [input.note.trim()];
        context = place.label;
        where = `New bullet under ${place.label}`;
      }

      const { system, user } = keywordDraftPrompt({
        keyword: input.keyword,
        job: job ?? JobSchema.parse({}),
        sources,
        original,
        context,
      });
      const res = await completeJson(getCfg(), { schema: KeywordDraftSchema, system, user });
      const text = res.text.trim();
      const check = checkKeywordDraft({
        keyword: input.keyword,
        draft: text,
        sources,
        original,
        context,
      });
      return check.ok
        ? { ok: true, text, target, original, where }
        : { ok: false, reason: check.reason };
    },
  });
}
