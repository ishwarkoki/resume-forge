import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeSchema } from "@resume-forge/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { TightenPanel } from "./TightenPanel.tsx";

const { completeJson } = vi.hoisted(() => ({ completeJson: vi.fn() }));
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  completeJson,
}));

const LONG_A = "Responsible for building ETL pipelines in Python that processed 2M rows daily";
const LONG_B = "Was responsible for maintaining Node.js services across 3 teams";

function setup(apiKey = "k".repeat(12)) {
  useWizard.getState().reset();
  const resume = ResumeSchema.parse({
    ...sampleGeneration.resume,
    summary: "Engineer who builds reliable data pipelines for analytics teams.",
    experience: [{ role: "Data Engineer", company: "Acme", bullets: [LONG_A, LONG_B] }],
  });
  useWizard.getState().setGeneration({ ...sampleGeneration, resume }, sampleJob);
  useSettings.setState({ apiKey });
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Toaster />
      <TightenPanel />
    </QueryClientProvider>,
  );
}

const bullets = (): string[] => useWizard.getState().resume?.experience[0]?.bullets ?? [];

beforeEach(() => {
  window.localStorage.clear();
  completeJson.mockReset();
});

describe("TightenPanel", () => {
  it("is disabled, with a reason, until an AI key is set", () => {
    setup("");
    expect(screen.getByRole("button", { name: /Tighten wording/ })).toBeDisabled();
    expect(screen.getByText(/add your AI key in step 3/i)).toBeInTheDocument();
  });

  it("shows before/after suggestions and reports dropped ones", async () => {
    completeJson.mockResolvedValue({
      edits: [
        {
          id: "experience.0.bullets.0",
          text: "Built Python ETL pipelines processing 2M rows daily",
        },
        // adds a number that was never there -> must be dropped
        { id: "summary", text: "Engineer building data pipelines for 50 analytics teams." },
      ],
    });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Tighten wording/ }));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText(
        /Dropped 1 suggestion that changed a fact or were not shorter/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(dialog).getByText(/Saves about \d+ characters/)).toBeInTheDocument();
    // nothing applied yet
    expect(bullets()[0]).toBe(LONG_A);
  });

  it("applies only the selected lines, then undo restores them", async () => {
    completeJson.mockResolvedValue({
      edits: [
        {
          id: "experience.0.bullets.0",
          text: "Built Python ETL pipelines processing 2M rows daily",
        },
        { id: "experience.0.bullets.1", text: "Maintained Node.js services across 3 teams" },
      ],
    });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Tighten wording/ }));
    const dialog = await screen.findByRole("dialog");
    const boxes = await within(dialog).findAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    const second = boxes[1];
    if (!second) throw new Error("missing checkbox");
    await user.click(second); // keep the second line as it was
    await user.click(within(dialog).getByRole("button", { name: /Apply selected \(1\)/ }));

    expect(bullets()).toEqual(["Built Python ETL pipelines processing 2M rows daily", LONG_B]);

    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(bullets()).toEqual([LONG_A, LONG_B]);
    });
  });

  it("shows a friendly error and lets the user retry", async () => {
    completeJson.mockRejectedValueOnce(new Error("boom"));
    completeJson.mockResolvedValueOnce({ edits: [] });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Tighten wording/ }));
    expect(await screen.findByText(/Something went wrong: boom/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Nothing could be shortened/)).toBeInTheDocument();
  });
});
