import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeSchema, type Resume } from "@resume-forge/core";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { KeywordDialog } from "./KeywordDialog.tsx";

const source = vi.hoisted(() => ({
  current: {
    profile: null as Resume | null,
    originalText: "",
    jobText: "",
    questions: [] as unknown[],
    answers: {},
  },
}));
vi.mock("@/stores/editorSource.ts", () => ({ useEditorSource: () => source.current }));

beforeEach(() => {
  window.localStorage.clear();
});

describe("KeywordDialog evidence source", () => {
  it("quotes the user's notes, not the other track's resume, for a built resume", () => {
    useWizard.getState().reset();
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    useWizard.setState({ origin: "build", resumeText: "Led a Spark migration at Other Corp." });
    source.current = {
      profile: ResumeSchema.parse({}),
      originalText: "At the cafe I wrote Spark jobs for the loyalty app.",
      jobText: "You will use Spark.",
      questions: [],
      answers: {},
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <KeywordDialog
          target={{ keyword: "Spark", tier: "must" }}
          onResolved={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    const evidence = within(screen.getByTestId("kw-evidence"));
    expect(evidence.getByText("In your notes")).toBeInTheDocument();
    expect(evidence.getByText(/wrote Spark jobs/)).toBeInTheDocument();
    expect(evidence.queryByText(/Other Corp/)).not.toBeInTheDocument();
  });
});
