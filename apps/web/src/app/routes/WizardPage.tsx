import { ArrowLeft, ArrowRight, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { RunPanel } from "@/components/RunPanel.tsx";
import { Button } from "@/components/ui/button.tsx";
import { EditorStep } from "@/features/editor/components/EditorStep.tsx";
import { InterviewStep } from "@/features/interview/components/InterviewStep.tsx";
import { JobStep } from "@/features/job-input/components/JobStep.tsx";
import { ProviderStep } from "@/features/provider-settings/components/ProviderStep.tsx";
import { useAnalyze, useGenerate } from "@/features/provider-settings/hooks/useLlmCalls.ts";
import { ResumeStep } from "@/features/resume-input/components/ResumeStep.tsx";
import { friendlyError } from "@/lib/errors.ts";
import { nextStep, prevStep } from "@/stores/gating.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard, type Step } from "@/stores/wizard.ts";
import { Header } from "../components/Header.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { keyReady, useGate } from "../useGate.ts";

export function WizardPage() {
  const step = useWizard((s) => s.step);
  const setStep = useWizard((s) => s.setStep);
  const hasAnalysis = useWizard((s) => s.analysis !== null);
  const apiKey = useSettings((s) => s.apiKey);
  const epoch = useSettings((s) => s.epoch);
  const { allowed, furthest } = useGate();
  const analyze = useAnalyze();
  const generate = useGenerate();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  // A persisted step may be ahead of what the data allows (e.g. after clearing): clamp it.
  const current: Step = allowed(step) ? step : furthest;
  useEffect(() => {
    if (current !== step) setStep(current);
  }, [current, step, setStep]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [current]);

  const runAnalyze = (): void => {
    analyze.mutate(undefined, {
      onSuccess: () => {
        toast.success("Analysis ready. A few questions for you.");
      },
    });
  };
  const runGenerate = (): void => {
    generate.mutate(undefined, {
      onSuccess: () => {
        toast.success("Your documents are ready to edit.");
      },
    });
  };

  const prev = prevStep(current);
  const next = nextStep(current);
  const wide = current === "editor";

  return (
    <>
      <Header>
        <Stepper current={current} allowed={allowed} onSelect={setStep} />
      </Header>
      <main
        ref={main}
        tabIndex={-1}
        className={`mx-auto w-full px-4 py-8 outline-none sm:px-6 ${wide ? "max-w-7xl" : "max-w-3xl"}`}
      >
        <div key={epoch} className="stagger">
          {current === "resume" && <ResumeStep />}
          {current === "job" && <JobStep />}
          {current === "key" && (
            <div className="space-y-4">
              <ProviderStep />
              <RunPanel
                pending={analyze.isPending}
                pendingMessage="Analyzing your resume against the job..."
                error={analyze.isError ? friendlyError(analyze.error) : null}
                onRetry={runAnalyze}
              />
            </div>
          )}
          {current === "interview" && (
            <InterviewStep
              generating={generate.isPending}
              error={generate.isError ? friendlyError(generate.error) : null}
              onRetry={runGenerate}
            />
          )}
          {current === "editor" && <EditorStep />}
        </div>

        <div className="mt-8 flex items-center justify-between gap-3">
          {prev ? (
            <Button
              variant="secondary"
              onClick={() => {
                setStep(prev);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {current === "key" && hasAnalysis && (
              <Button
                variant="ghost"
                onClick={() => {
                  setStep("interview");
                }}
              >
                Use previous analysis
              </Button>
            )}
            {current === "key" && (
              <Button disabled={!keyReady(apiKey) || analyze.isPending} onClick={runAnalyze}>
                <Sparkles className="size-4" aria-hidden="true" />
                {hasAnalysis ? "Re-analyze" : "Analyze"}
              </Button>
            )}
            {current === "interview" && (
              <Button disabled={generate.isPending} onClick={runGenerate}>
                <Wand2 className="size-4" aria-hidden="true" />
                Generate documents
              </Button>
            )}
            {(current === "resume" || current === "job") && next && (
              <Button
                disabled={!allowed(next)}
                onClick={() => {
                  setStep(next);
                }}
              >
                Next
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
