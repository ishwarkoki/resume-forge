import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleExtraction } from "./fixtures.test-util.ts";
import { ReviewStep } from "./ReviewStep.tsx";

const { completeJson } = vi.hoisted(() => ({ completeJson: vi.fn() }));
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  completeJson,
}));

function setup(withJob = false) {
  useBuild.getState().setExtraction(sampleExtraction(withJob));
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Toaster />
      <ReviewStep />
    </QueryClientProvider>,
  );
}

const entry = (key: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[data-entry="${key}"]`);
  if (!el) throw new Error(`no entry ${key}`);
  return el;
};

beforeEach(() => {
  window.localStorage.clear();
  completeJson.mockReset();
  useBuild.getState().reset();
  useWizard.getState().reset();
  useWizard.getState().setTrack("build");
  useWizard.getState().setStep("review");
});

describe("ReviewStep", () => {
  it("shows each flag inside its own entry and counts what needs checking", () => {
    setup();
    expect(within(entry("experience.0")).getByText(/Self-employed/)).toBeInTheDocument();
    expect(within(entry("projects.0")).getByText(/Reduced latency by 40%/)).toBeInTheDocument();
    expect(screen.getByText(/things to check/)).toBeInTheDocument();
    expect(screen.getByLabelText("Company for Barista")).toHaveValue("");
  });

  it("restores a removed value only when the user says it is true", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(
      within(entry("experience.0")).getByRole("button", { name: "It's true, keep it" }),
    );
    expect(useBuild.getState().extraction?.profile.experience[0]?.company).toBe("Self-employed");
    expect(within(entry("experience.0")).queryByTestId("flag")).not.toBeInTheDocument();
  });

  it("restores a dropped line as a new line and dismisses with Got it", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(
      within(entry("projects.0")).getByRole("button", { name: "It's true, keep it" }),
    );
    expect(useBuild.getState().extraction?.profile.projects[0]?.bullets).toContain(
      "Reduced latency by 40%",
    );
    expect(useBuild.getState().dismissed).toContain("flag-2");
    await user.click(within(entry("experience.0")).getByRole("button", { name: "Got it" }));
    expect(useBuild.getState().dismissed).toContain("flag-1");
    expect(useBuild.getState().extraction?.profile.experience[0]?.company).toBe("");
  });

  it("Leave blank lowers the count and Nothing left appears at zero", async () => {
    const user = userEvent.setup();
    setup();
    const count = (): number =>
      Number(/(\d+) thing/.exec(screen.getByText(/things? to check/).textContent)?.[1]);
    const before = count();
    await user.click(screen.getByRole("button", { name: "Leave blank" }));
    expect(count()).toBe(before - 1);
    await user.click(within(entry("experience.0")).getByRole("button", { name: "Got it" }));
    await user.click(within(entry("projects.0")).getByRole("button", { name: "Got it" }));
    expect(screen.getByText("Nothing left to check.")).toBeInTheDocument();
  });

  it("edits fields and lines, leaves an entry out, and adds a line", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText("Company for Barista"), "Blue Bottle");
    expect(useBuild.getState().extraction?.profile.experience[0]?.company).toBe("Blue Bottle");
    await user.click(within(entry("experience.0")).getByRole("button", { name: "Add a line" }));
    expect(useBuild.getState().extraction?.profile.experience[0]?.bullets).toHaveLength(2);
    const [, second] = within(entry("experience.0")).getAllByRole("button", {
      name: "Remove line",
    });
    if (!second) throw new Error("no second line");
    await user.click(second);
    expect(useBuild.getState().extraction?.profile.experience[0]?.bullets).toHaveLength(1);
    await user.click(within(entry("projects.0")).getByRole("button", { name: "Leave out" }));
    expect(useBuild.getState().removed).toContain("projects.0");
    expect(within(entry("projects.0")).getByText("Left out")).toBeInTheDocument();
  });

  it("shows the keyword block only with a job and lets the user mark a gap", async () => {
    const user = userEvent.setup();
    const { unmount } = setup(false);
    expect(screen.queryByText("The job asks for these")).not.toBeInTheDocument();
    unmount();
    setup(true);
    expect(screen.getByText("The job asks for these")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "I have not used Docker" }));
    expect(useBuild.getState().skippedKeywords).toContain("Docker");
  });

  it("shows the empty state and disables Draft when nothing was found", () => {
    useBuild.getState().setExtraction({
      ...sampleExtraction(),
      profile: {
        ...sampleExtraction().profile,
        experience: [],
        projects: [],
        education: [],
        skills: [],
      },
      flags: [],
      questions: [],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReviewStep />
      </QueryClientProvider>,
    );
    expect(screen.getByText(/couldn't find any jobs, projects or schooling/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft my resume" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Back to notes" })).toBeInTheDocument();
  });

  it("warns before replacing an existing editor resume", () => {
    useWizard.getState().loadBuiltResume({
      resume: sampleExtraction().profile,
      coverLetter: null,
      job: null,
      order: [],
      hidden: [],
    });
    setup();
    expect(screen.getByText(/replaces the resume in your editor/)).toBeInTheDocument();
  });

  it("shows a loading state and an error with Try again while drafting", async () => {
    const user = userEvent.setup();
    completeJson.mockRejectedValue(new Error("boom"));
    setup();
    await user.click(screen.getByRole("button", { name: "Draft my resume" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/boom/);
    expect(screen.getByRole("button", { name: /Try again/ })).toBeInTheDocument();
  });
});
