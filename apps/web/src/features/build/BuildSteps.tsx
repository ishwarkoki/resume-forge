import { BuildKeyStep } from "./BuildKeyStep.tsx";
import { NotesStep } from "./NotesStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";
import { SectionsStep } from "./SectionsStep.tsx";

/** The build track's four steps before the editor. Lazy-loaded by WizardPage as one chunk. */
export function BuildSteps({ step }: { step: "notes" | "sections" | "key" | "review" }) {
  switch (step) {
    case "notes":
      return <NotesStep />;
    case "sections":
      return <SectionsStep />;
    case "key":
      return <BuildKeyStep />;
    case "review":
      return <ReviewStep />;
  }
}
