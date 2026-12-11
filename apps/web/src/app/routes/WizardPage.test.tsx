import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { WizardPage } from "./WizardPage.tsx";

vi.mock("@/features/build/BuildSteps.tsx", () => ({
  BuildSteps: ({ step }: { step: string }) => <div data-testid="build-step">{step}</div>,
}));

function setup() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <MemoryRouter>
          <WizardPage />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useWizard.getState().reset();
  useBuild.getState().reset();
  useSettings.getState().resetAll();
});

describe("WizardPage gating", () => {
  it("starts on the resume step with later steps locked", () => {
    setup();
    expect(
      screen.getByRole("heading", { name: /Tailor your resume to any job/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Job/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Editor/ })).toBeDisabled();
  });

  it("walks through resume -> job -> key, and Back keeps state", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByLabelText("Resume text"));
    await user.paste(
      "Ada Lovelace. Data engineer with eight years of experience building pipelines.",
    );
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeEnabled();
    await user.click(next);

    expect(screen.getByLabelText(/Paste the full job posting/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.click(screen.getByLabelText(/Paste the full job posting/));
    await user.paste("Senior data engineer. Requires Python, Spark and Airflow.");
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByRole("heading", { name: /Bring your own AI key/ })).toBeInTheDocument();
    const analyze = screen.getByRole("button", { name: "Analyze" });
    expect(analyze).toBeDisabled();
    await user.type(screen.getByLabelText("API key"), "test-key-123456");
    expect(analyze).toBeEnabled();
    expect(window.sessionStorage.length).toBeGreaterThan(0);
    expect(window.localStorage.getItem("rf.apiKey.v1")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Resume text")).toHaveValue(
      "Ada Lovelace. Data engineer with eight years of experience building pipelines.",
    );
    expect(screen.getByRole("button", { name: /Editor/ })).toBeDisabled();
  });

  it("clamps a persisted step that the data no longer allows", () => {
    useWizard.getState().setStep("editor");
    setup();
    expect(screen.getByLabelText("Resume text")).toBeInTheDocument();
    expect(useWizard.getState().step).toBe("resume");
  });
});

describe("WizardPage door link and build track", () => {
  it("offers a door to the build flow on the first screen", () => {
    setup();
    expect(
      screen.getByRole("link", { name: /No resume yet\? Build one from your notes/ }),
    ).toHaveAttribute("href", "/build");
  });

  it("renders the lazy build step and the build stepper on the build track", async () => {
    useWizard.getState().setTrack("build");
    setup();
    expect(await screen.findByTestId("build-step")).toHaveTextContent("notes");
    expect(screen.getByRole("button", { name: /Step 2: Sections/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Analyze" })).toBeNull();
  });

  it("unlocks later build steps from the notes and keeps tailor steps out", async () => {
    useWizard.getState().setTrack("build");
    useBuild.getState().setNotes("n".repeat(60));
    useWizard.getState().setStep("key");
    setup();
    expect(await screen.findByTestId("build-step")).toHaveTextContent("key");
    expect(screen.getByRole("button", { name: /Step 2: Sections/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Step 4: Review/ })).toBeDisabled();
  });

  it("clamps a tailor-only step persisted on the build track", async () => {
    useWizard.getState().setTrack("build");
    useWizard.setState({ step: "interview" });
    setup();
    expect(await screen.findByTestId("build-step")).toHaveTextContent("notes");
    expect(useWizard.getState().step).toBe("notes");
  });

  it("still opens the tailor editor for a legacy resume with no origin", () => {
    useWizard.setState({
      resumeText: "x".repeat(60),
      jobText: "y".repeat(40),
      step: "editor",
    });
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    useWizard.setState({
      origin: null,
      analysis: { profile: sampleGeneration.resume, job: sampleJob, gaps: [], questions: [] },
    });
    setup();
    expect(useWizard.getState().step).toBe("editor");
  });
});
