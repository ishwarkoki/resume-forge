import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { useWizard } from "@/stores/wizard.ts";
import { EditorStep } from "./EditorStep.tsx";

// jsdom has no canvas; PDF output itself is covered in features/pdf/render.test.ts.
vi.mock("@/features/pdf/PdfPreview.tsx", () => ({
  PdfPreview: ({ kind }: { kind: string }) => <div data-testid="pdf-preview" data-kind={kind} />,
}));

function setup() {
  useWizard.getState().reset();
  useWizard.getState().setGeneration(sampleGeneration, sampleJob);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <EditorStep />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("EditorStep", () => {
  it("shows the PDF preview and the style picker", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByTestId("pdf-preview")).toHaveAttribute("data-kind", "resume");
    expect(screen.getByRole("radio", { name: "Classic" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Deedy" }));
    expect(screen.getByRole("radio", { name: "Deedy" })).toBeChecked();
    expect(useWizard.getState().layout.template).toBe("deedy");
  });

  it("lets the user pick an accent colour", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByRole("radio", { name: "Template colour" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Crimson" }));
    expect(screen.getByRole("radio", { name: "Crimson" })).toBeChecked();
    expect(useWizard.getState().layout.accent).toBe("crimson");
  });

  it("toggles fit-to-one-page for the resume only", async () => {
    const user = userEvent.setup();
    setup();
    const fit = screen.getByRole("switch", { name: "Fit to 1 page" });
    expect(fit).not.toBeChecked();
    await user.click(fit);
    expect(fit).toBeChecked();
    expect(useWizard.getState().layout.fit).toBe(true);
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(screen.queryByRole("switch", { name: "Fit to 1 page" })).not.toBeInTheDocument();
  });

  it("writes form edits to the store (which drives the preview)", async () => {
    const user = userEvent.setup();
    setup();
    const name = screen.getByLabelText("Full name");
    await user.clear(name);
    await user.type(name, "Grace Hopper");
    expect(useWizard.getState().resume?.basics.name).toBe("Grace Hopper");
  });

  it("editing a bullet (one per line) updates the store", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(
      screen.getByLabelText(/Role 1 bullets/),
      "{Enter}Mentored two junior engineers.",
    );
    expect(useWizard.getState().resume?.experience[0]?.bullets).toContain(
      "Mentored two junior engineers.",
    );
  });

  it("flags missing keywords in red with an honesty note", () => {
    setup();
    const missing = screen.getByText("Spark").closest("li");
    expect(missing).toHaveAttribute("data-found", "false");
    expect(screen.getByText("Python").closest("li")).toHaveAttribute("data-found", "true");
    expect(screen.getByText(/Only add skills that are true for you/)).toBeInTheDocument();
  });

  it("adds a suggested project to the resume, tagged as a personal project", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /I built this: add Spark Taxi Pipeline/ }));
    expect(screen.getByText("Added to your resume")).toBeInTheDocument();
    // form reloaded from the store, so the new project is editable
    expect(screen.getByLabelText("Project 1 name")).toHaveValue(
      "Spark Taxi Pipeline (personal project)",
    );
  });

  it("switches to the cover letter tab and edits it", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(screen.getByTestId("pdf-preview")).toHaveAttribute("data-kind", "cover");
    await user.type(screen.getByLabelText("Salutation"), "!");
    expect(useWizard.getState().coverLetter?.salutation).toBe("Dear Pat,!");
  });
});
