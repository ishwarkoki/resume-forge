import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LlmError } from "@resume-forge/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { BuildKeyStep } from "./BuildKeyStep.tsx";
import { sampleExtraction } from "./fixtures.test-util.ts";

const { completeJson, sampleExtractionRef } = vi.hoisted(
  (): { completeJson: ReturnType<typeof vi.fn>; sampleExtractionRef: { value: unknown } } => ({
    completeJson: vi.fn(),
    sampleExtractionRef: { value: null },
  }),
);
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  completeJson,
  finishExtraction: () => sampleExtractionRef.value,
}));

function setup(apiKey = "k".repeat(12)) {
  useSettings.setState({ apiKey });
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Toaster />
        <BuildKeyStep />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  completeJson.mockReset();
  sampleExtractionRef.value = sampleExtraction();
  useBuild.getState().reset();
  useWizard.getState().reset();
  useWizard.getState().setTrack("build");
  useBuild
    .getState()
    .setNotes("barista at Blue Bottle summer 2024, ana.r@example.com, 555 123 4567");
  useWizard.getState().setStep("key");
});

describe("BuildKeyStep", () => {
  it("disables Read my notes until a key is set", () => {
    setup("");
    expect(screen.getByRole("button", { name: "Read my notes" })).toBeDisabled();
  });

  it("reads the notes and goes to Review", async () => {
    const user = userEvent.setup();
    completeJson.mockResolvedValue({});
    setup();
    await user.click(screen.getByRole("button", { name: "Read my notes" }));
    await waitFor(() => {
      expect(useWizard.getState().step).toBe("review");
    });
    expect(completeJson).toHaveBeenCalledTimes(1);
    expect(useBuild.getState().extraction?.profile.basics.name).toBe("Ana Rivera");
    expect(await screen.findByText(/Here's what we understood/)).toBeInTheDocument();
  });

  it("shows a friendly key error and recovers on retry", async () => {
    const user = userEvent.setup();
    completeJson
      .mockRejectedValueOnce(new LlmError("bad key", "auth", 401))
      .mockResolvedValueOnce({});
    setup();
    await user.click(screen.getByRole("button", { name: "Read my notes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/rejected your API key/);
    await user.click(screen.getByRole("button", { name: /Try again/ }));
    await waitFor(() => {
      expect(useWizard.getState().step).toBe("review");
    });
  });

  it("explains a rate limit", async () => {
    const user = userEvent.setup();
    completeJson.mockRejectedValue(new LlmError("slow down", "rate_limit", 429));
    setup();
    await user.click(screen.getByRole("button", { name: "Read my notes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Rate limit reached/);
  });

  it("Write it myself opens the editor with the literal contact details and no AI call", async () => {
    const user = userEvent.setup();
    setup("");
    await user.click(screen.getByRole("button", { name: "Write it myself" }));
    expect(completeJson).not.toHaveBeenCalled();
    const w = useWizard.getState();
    expect(w.step).toBe("editor");
    expect(w.origin).toBe("build");
    expect(w.resume?.basics.email).toBe("ana.r@example.com");
    expect(w.job).toBeNull();
  });

  it("warns that an existing editor resume will be replaced", () => {
    useWizard.getState().setGeneration(sampleGeneration, sampleJob);
    setup("");
    expect(screen.getByText(/replaces the resume in your editor/)).toBeInTheDocument();
  });

  it("offers the previous reading when one exists", async () => {
    const user = userEvent.setup();
    useBuild.getState().setExtraction(sampleExtraction());
    setup();
    await user.click(screen.getByRole("button", { name: "Use previous reading" }));
    expect(useWizard.getState().step).toBe("review");
  });
});
