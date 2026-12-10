import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Textarea } from "@/components/ui/input.tsx";
import { FieldHint, Label } from "@/components/ui/label.tsx";
import { MIN_JOB_CHARS } from "@/stores/gating.ts";
import { useWizard } from "@/stores/wizard.ts";

export function JobStep() {
  const jobText = useWizard((s) => s.jobText);
  const setJobText = useWizard((s) => s.setJobText);
  const chars = jobText.trim().length;
  return (
    <div className="space-y-6 animate-rise">
      <h1 className="text-2xl font-semibold tracking-tight">Which job are you applying for?</h1>
      <Card className="space-y-3">
        <CardTitle>2. Job description</CardTitle>
        <div>
          <Label htmlFor="job-text">Paste the full job posting</Label>
          <Textarea
            id="job-text"
            rows={14}
            value={jobText}
            onChange={(e) => {
              setJobText(e.target.value);
            }}
            placeholder="Responsibilities, requirements, tools, and the company name."
            aria-describedby="job-hint"
            className="mt-1"
          />
          <FieldHint id="job-hint">
            {chars < MIN_JOB_CHARS
              ? `Add at least ${MIN_JOB_CHARS} characters to continue.`
              : "Include the requirements section: it drives the keyword check."}
          </FieldHint>
        </div>
      </Card>
    </div>
  );
}
