import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { WizardPage } from "./WizardPage.tsx";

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
