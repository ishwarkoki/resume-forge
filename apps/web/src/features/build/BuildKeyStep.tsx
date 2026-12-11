import { PenLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { RunPanel } from "@/components/RunPanel.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { StepNav } from "@/app/components/StepNav.tsx";
import { keyReady } from "@/app/useGate.ts";
import { ProviderStep } from "@/features/provider-settings/components/ProviderStep.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { prevStep } from "@/stores/gating.ts";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { REPLACE_WARNING } from "./copy.ts";
import { useExtract } from "./useExtract.ts";
import { writeItMyself } from "./usePolish.ts";

export function BuildKeyStep() {
  const apiKey = useSettings((s) => s.apiKey);
  const hasExtraction = useBuild((s) => s.extraction !== null);
  const hasResume = useWizard((s) => s.resume !== null);
  const setStep = useWizard((s) => s.setStep);
  const extract = useExtract();
  const back = prevStep("key", "build");

  const run = (): void => {
    extract.mutate(undefined, {
      onSuccess: () => {
        toast.success("Here's what we understood. Check it before we draft.");
      },
    });
  };

  return (
    <>
      <div className="space-y-4">
        <ProviderStep />
        <RunPanel
          pending={extract.isPending}
          pendingMessage="Reading your notes..."
          error={extract.isError ? friendlyError(extract.error) : null}
          onRetry={run}
        />
        <Card className="space-y-3">
          <CardTitle>No AI key?</CardTitle>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Build it yourself instead. We start a blank resume with the email, phone and links from
            your notes, and keep your notes beside the editor.
          </p>
          {hasResume && (
            <p
              role="note"
              className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
            >
              {REPLACE_WARNING}
            </p>
          )}
          <Button variant="secondary" onClick={writeItMyself}>
            <PenLine className="size-4" aria-hidden="true" />
            Write it myself
          </Button>
        </Card>
      </div>
      <StepNav
        onBack={
          back
            ? () => {
                setStep(back);
              }
            : undefined
        }
      >
        {hasExtraction && (
          <Button
            variant="ghost"
            onClick={() => {
              setStep("review");
            }}
          >
            Use previous reading
          </Button>
        )}
        <Button disabled={!keyReady(apiKey) || extract.isPending} onClick={run}>
          <Sparkles className="size-4" aria-hidden="true" />
          {extract.isPending ? "Reading your notes..." : "Read my notes"}
        </Button>
      </StepNav>
    </>
  );
}
