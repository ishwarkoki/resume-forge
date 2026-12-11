import { resumeToPlainText, type Resume } from "@resume-forge/core";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";

/** Offered when a resume has no job: carries it over to the tailor track as the starting point. */
export function TailorBridge({ resume }: { resume: Resume }) {
  const startTailorFrom = useWizard((s) => s.startTailorFrom);
  const go = (): void => {
    const jobText = useBuild.getState().jobText.trim();
    startTailorFrom(resumeToPlainText(resume), jobText || undefined);
    toast("Your resume is the starting point. Add the job next.");
  };
  return (
    <Card className="space-y-2 p-4" data-testid="tailor-bridge">
      <CardTitle className="text-base">Applying somewhere?</CardTitle>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Paste the job posting and we will tailor this resume to it, with a keyword check and a cover
        letter.
      </p>
      <Button size="sm" variant="secondary" onClick={go}>
        Tailor this resume to a job
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </Card>
  );
}
