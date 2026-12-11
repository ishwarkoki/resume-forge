import { Check, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { keyReady } from "@/app/useGate.ts";
import type { PdfPick } from "@/features/pdf/pick.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { useFocusRequest } from "@/stores/focus.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { diffWords } from "@/features/tighten/diff.ts";
import { Words } from "@/features/tighten/Words.tsx";
import { useRewrite } from "./useRewrite.ts";

const WIDTH = 336;
const MARGIN = 8;

/** Keeps the popover on screen: below-right of the click, flipped up or left when it won't fit. */
export function placePopover(
  x: number,
  y: number,
  viewport: { width: number; height: number },
  size: { width: number; height: number } = { width: WIDTH, height: 260 },
): { left: number; top: number } {
  const w = Math.min(size.width, viewport.width - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(x + 6, viewport.width - w - MARGIN));
  const below = y + 14;
  const top =
    below + size.height <= viewport.height - MARGIN
      ? below
      : Math.max(MARGIN, y - size.height - 14);
  return { left, top };
}

export function RewritePopover({ pick, onClose }: { pick: PdfPick; onClose: () => void }) {
  const { candidate } = pick;
  const apiKey = useSettings((s) => s.apiKey);
  const noJob = useWizard((s) => s.job === null);
  const rewrite = useRewrite();
  const [instruction, setInstruction] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const canRewrite = candidate.kind !== "fact";
  const ready = keyReady(apiKey);

  // Escape or a click elsewhere dismisses the popover.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && box.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [onClose]);

  if (!canRewrite) return null;

  const run = (e?: SyntheticEvent): void => {
    e?.preventDefault();
    rewrite.mutate({ candidate, instruction });
  };

  const outcome = rewrite.data;
  const proposal = outcome?.ok ? outcome.text : null;

  const accept = (): void => {
    if (proposal === null) return;
    const { bridge, requestFocus } = useFocusRequest.getState();
    const applied = bridge?.applyText(candidate.fieldId, candidate.line, proposal, candidate.text);
    if (!applied) {
      toast.error("Could not find that field any more. Nothing was changed.");
      onClose();
      return;
    }
    requestFocus(candidate.fieldId, candidate.line);
    toast.success("Rewrite applied.", {
      action: {
        label: "Undo",
        onClick: () => {
          useFocusRequest
            .getState()
            .bridge?.applyText(candidate.fieldId, candidate.line, candidate.text, proposal);
        },
      },
    });
    onClose();
  };

  const { left, top } = placePopover(pick.x, pick.y, {
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const diff = proposal === null ? null : diffWords(candidate.text, proposal);

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={noJob ? "Improve this line" : "Rewrite for this job"}
      data-testid="rewrite-popover"
      style={{ left, top, width: `min(${WIDTH}px, calc(100vw - ${MARGIN * 2}px))` }}
      className="fixed z-50 max-h-[calc(100vh-1rem)] space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-xl dark:border-slate-700 dark:bg-slate-900"
    >
      <p className="line-clamp-3 text-xs text-slate-500 dark:text-slate-400">{candidate.text}</p>

      {diff === null ? (
        <form onSubmit={run} className="space-y-2">
          <label htmlFor="rewrite-instruction" className="sr-only">
            Optional instruction for the rewrite
          </label>
          <Input
            id="rewrite-instruction"
            value={instruction}
            onChange={(e) => {
              setInstruction(e.target.value);
            }}
            placeholder="Optional: e.g. stress teamwork"
            className="h-9"
            disabled={rewrite.isPending}
          />
          {!ready && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Add your AI key in step 3 to rewrite with AI.
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={!ready || rewrite.isPending}>
              {rewrite.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="size-4" aria-hidden="true" />
              )}
              {rewrite.isPending
                ? noJob
                  ? "Improving..."
                  : "Rewriting..."
                : noJob
                  ? "Improve this line"
                  : "Rewrite for this job"}
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
          <div role="status" aria-live="polite">
            {rewrite.isError && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {friendlyError(rewrite.error)} Press the button to try again.
              </p>
            )}
            {outcome && !outcome.ok && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Rewrite discarded to protect your facts. {outcome.reason} Try again, or add an
                instruction.
              </p>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div role="status" aria-live="polite" className="space-y-1">
            <p className="text-slate-600 dark:text-slate-400">
              <span className="sr-only">Before: </span>
              <Words segments={diff.before} tone="removed" />
            </p>
            <p className="text-slate-900 dark:text-slate-50">
              <span className="sr-only">After: </span>
              <Words segments={diff.after} tone="added" />
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={accept}>
              <Check className="size-4" aria-hidden="true" />
              Accept
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose}>
              <X className="size-4" aria-hidden="true" />
              Reject
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                run();
              }}
            >
              Try again
            </Button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
