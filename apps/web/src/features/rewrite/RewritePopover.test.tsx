import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type * as Core from "@resume-forge/core";
import type { FieldCandidate, Job } from "@resume-forge/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResumeForm } from "@/features/editor/components/ResumeForm.tsx";
import { useFocusRequest } from "@/stores/focus.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { RewritePopover, placePopover } from "./RewritePopover.tsx";

const complete = vi.hoisted(() =>
  vi.fn<(cfg: unknown, req: { user: string }) => Promise<unknown>>(),
);
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<typeof Core>()),
  completeJson: complete,
}));

const ORIGINAL = "Built ETL pipelines in Python processing 2M rows daily.";
const candidate: FieldCandidate = {
  fieldId: "experience.0.bullets",
  line: 0,
  text: ORIGINAL,
  kind: "bullet",
  section: "experience",
};

function setup(onClose = vi.fn(), c: FieldCandidate = candidate, job: Job | null = sampleJob) {
  useWizard.getState().reset();
  useWizard.getState().setGeneration(sampleGeneration, job);
  useFocusRequest.setState({ request: null, bridge: null });
  useSettings.setState({ apiKey: "k".repeat(24) });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <ResumeForm />
      <RewritePopover pick={{ candidate: c, x: 100, y: 100 }} onClose={onClose} />
    </QueryClientProvider>,
  );
  return onClose;
}

beforeEach(() => {
  window.localStorage.clear();
  complete.mockReset();
});

describe("RewritePopover", () => {
  it("says Improve this line when there is no job", async () => {
    const user = userEvent.setup();
    setup(vi.fn(), candidate, null);
    expect(screen.getByRole("dialog", { name: "Improve this line" })).toBeInTheDocument();
    complete.mockResolvedValue({
      text: "Engineered ETL pipelines in Python processing 2M rows daily.",
    });
    await user.click(screen.getByRole("button", { name: "Improve this line" }));
    await screen.findByRole("button", { name: "Accept" });
    expect(complete.mock.calls[0]?.[1]?.user).not.toContain("MUST HAVE");
  });

  it("shows a word diff and writes the accepted text into only that bullet", async () => {
    const user = userEvent.setup();
    const onClose = setup();
    complete.mockResolvedValue({
      text: "Engineered ETL pipelines in Python processing 2M rows daily.",
    });
    await user.type(screen.getByLabelText("Optional instruction for the rewrite"), "stronger verb");
    await user.click(screen.getByRole("button", { name: "Rewrite for this job" }));
    await screen.findByRole("button", { name: "Accept" });
    expect(screen.getByText("Engineered")).toBeInTheDocument();
    expect(complete.mock.calls[0]?.[1]?.user).toContain("USER INSTRUCTION: stronger verb");

    await user.click(screen.getByRole("button", { name: "Accept" }));
    expect(screen.getByLabelText(/Role 1 bullets/)).toHaveValue(
      "Engineered ETL pipelines in Python processing 2M rows daily.",
    );
    await waitFor(() => {
      expect(useWizard.getState().resume?.experience[0]?.bullets[0]).toMatch(/^Engineered/);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("leaves the field untouched on Reject", async () => {
    const user = userEvent.setup();
    const onClose = setup();
    complete.mockResolvedValue({
      text: "Engineered ETL pipelines in Python processing 2M rows daily.",
    });
    await user.click(screen.getByRole("button", { name: "Rewrite for this job" }));
    await user.click(await screen.findByRole("button", { name: "Reject" }));
    expect(screen.getByLabelText(/Role 1 bullets/)).toHaveValue(ORIGINAL);
    expect(onClose).toHaveBeenCalled();
  });

  it("discards a rewrite that drops a number and offers another try", async () => {
    const user = userEvent.setup();
    setup();
    complete.mockResolvedValueOnce({ text: "Built ETL pipelines in Python daily." });
    await user.click(screen.getByRole("button", { name: "Rewrite for this job" }));
    expect(await screen.findByText(/Rewrite discarded to protect your facts/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept" })).not.toBeInTheDocument();

    complete.mockResolvedValueOnce({
      text: "Developed ETL pipelines in Python processing 2M rows daily.",
    });
    await user.click(screen.getByRole("button", { name: "Rewrite for this job" }));
    expect(await screen.findByRole("button", { name: "Accept" })).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    const onClose = setup();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing for a fact field", () => {
    setup(vi.fn(), { ...candidate, fieldId: "experience.0.company", kind: "fact" });
    expect(screen.queryByTestId("rewrite-popover")).not.toBeInTheDocument();
  });

  it("shows a friendly error when the call fails", async () => {
    const user = userEvent.setup();
    setup();
    complete.mockRejectedValue(new Error("boom"));
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Rewrite for this job" }));
    });
    expect(await screen.findByText(/Something went wrong: boom/)).toBeInTheDocument();
  });
});

describe("placePopover", () => {
  const vp = { width: 1000, height: 700 };
  it("sits below and right of the click", () => {
    expect(placePopover(100, 100, vp)).toEqual({ left: 106, top: 114 });
  });
  it("stays on screen near the edges", () => {
    const { left, top } = placePopover(990, 690, vp);
    expect(left + 336).toBeLessThanOrEqual(1000);
    expect(top).toBeLessThan(690);
  });
});
