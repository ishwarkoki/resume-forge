import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeSchema, type Job } from "@resume-forge/core";
import type * as Core from "@resume-forge/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AtsPanel } from "@/features/editor/components/AtsPanel.tsx";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";

const complete = vi.hoisted(() =>
  vi.fn<(cfg: unknown, req: { user: string }) => Promise<unknown>>(),
);
vi.mock("@resume-forge/core", async (importOriginal) => ({
  ...(await importOriginal<typeof Core>()),
  completeJson: complete,
}));

const dagResume = ResumeSchema.parse({
  ...sampleGeneration.resume,
  experience: [
    {
      role: "Data Engineer",
      company: "Analytical Engines Ltd",
      location: "London",
      dates: "2020 - 2024",
      bullets: [
        "Built ETL pipelines in Python processing 2M rows daily.",
        "Scheduled nightly DAG runs with cron and a custom scheduler.",
      ],
    },
  ],
});

function Harness() {
  const resume = useWizard((s) => s.resume);
  const job = useWizard((s) => s.job);
  return resume && job ? <AtsPanel resume={resume} job={job} /> : null;
}

function setup(job: Job = sampleJob, resume = sampleGeneration.resume) {
  useWizard.getState().reset();
  useWizard.getState().setGeneration({ ...sampleGeneration, resume }, job);
  useWizard.setState({
    jobText: "You will build batch pipelines with Python, Spark and Airflow on AWS.",
  });
  useSettings.setState({ apiKey: "k".repeat(24) });
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <Harness />
    </QueryClientProvider>,
  );
}

const pill = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const score = () => screen.getByTestId("ats-score").textContent;

beforeEach(() => {
  window.localStorage.clear();
  complete.mockReset();
});

describe("clickable keyword pills", () => {
  it("renders missing keywords as buttons and found ones as plain text", () => {
    setup();
    expect(pill("Spark")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Python/ })).not.toBeInTheDocument();
    expect(screen.getByText("Python").closest("li")).toHaveAttribute("data-found", "true");
  });

  it("opens a panel with the job sentence and explains there is no evidence to draft from", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    expect(within(dialog).getByTestId("kw-jd-context")).toHaveTextContent(
      /Python, Spark and Airflow/,
    );
    expect(within(dialog).getByTestId("kw-no-evidence")).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Let AI draft from my resume" }),
    ).not.toBeInTheDocument();
    // attest path is gated
    expect(within(dialog).getByRole("button", { name: "Add my input" })).toBeDisabled();
  });

  it("attest path: note + attestation -> AI bullet -> diff -> Accept raises coverage live", async () => {
    const user = userEvent.setup();
    setup();
    expect(score()).toBe("43%");
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.type(
      within(dialog).getByLabelText(/What did you actually do with Spark/),
      "Used Spark in a side project to process taxi trips",
    );
    await user.selectOptions(
      within(dialog).getByLabelText("Where did you do this?"),
      "experience.0",
    );
    await user.click(within(dialog).getByLabelText("I have real experience with Spark"));
    complete.mockResolvedValue({ text: "Used Spark in a side project to process taxi trips." });
    await user.click(within(dialog).getByRole("button", { name: "Add my input" }));
    const preview = await screen.findByTestId("kw-preview");
    expect(preview).toHaveTextContent(/New bullet under Data Engineer at Analytical Engines Ltd/);
    // the model saw only the user's note as source
    expect(complete.mock.calls[0]?.[1]?.user).toContain("- Used Spark in a side project");
    // nothing is written before Accept
    expect(useWizard.getState().resume?.experience[0]?.bullets).toHaveLength(1);
    await user.click(within(preview).getByRole("button", { name: "Accept" }));
    await waitFor(() => {
      expect(useWizard.getState().resume?.experience[0]?.bullets).toContain(
        "Used Spark in a side project to process taxi trips.",
      );
    });
    expect(score()).toBe("86%");
    expect(screen.getByText("Spark").closest("li")).toHaveAttribute("data-found", "true");
    expect(screen.queryByTestId("keyword-dialog")).not.toBeInTheDocument();
  });

  it("Reject leaves the resume untouched", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.type(
      within(dialog).getByLabelText(/What did you actually do with Spark/),
      "Used Spark in a side project",
    );
    await user.selectOptions(
      within(dialog).getByLabelText("Where did you do this?"),
      "experience.0",
    );
    await user.click(within(dialog).getByLabelText("I have real experience with Spark"));
    complete.mockResolvedValue({ text: "Used Spark in a side project." });
    await user.click(within(dialog).getByRole("button", { name: "Add my input" }));
    await user.click(await screen.findByRole("button", { name: "Reject" }));
    expect(useWizard.getState().resume?.experience[0]?.bullets).toHaveLength(1);
    expect(score()).toBe("43%");
  });

  it("discards an AI draft that invents a number, tool or employer", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.type(
      within(dialog).getByLabelText(/What did you actually do with Spark/),
      "Used Spark in a side project",
    );
    await user.selectOptions(
      within(dialog).getByLabelText("Where did you do this?"),
      "experience.0",
    );
    await user.click(within(dialog).getByLabelText("I have real experience with Spark"));
    complete.mockResolvedValue({ text: "Led Spark migrations for 40 teams at Google." });
    await user.click(within(dialog).getByRole("button", { name: "Add my input" }));
    expect(await screen.findByTestId("kw-discarded")).toHaveTextContent(/protect your facts/);
    expect(screen.queryByTestId("kw-preview")).not.toBeInTheDocument();
    expect(useWizard.getState().resume?.experience[0]?.bullets).toHaveLength(1);
  });

  it("evidence path: AI rewords the bullet that already shows the skill", async () => {
    const user = userEvent.setup();
    setup({ ...sampleJob, must_have: ["Python", "Airflow"], nice_to_have: [] }, dagResume);
    await user.click(pill("Airflow"));
    const dialog = await screen.findByTestId("keyword-dialog");
    expect(within(dialog).getByTestId("kw-evidence")).toHaveTextContent(
      /Scheduled nightly DAG runs/,
    );
    complete.mockResolvedValue({
      text: "Scheduled nightly DAG runs with Airflow, cron and a custom scheduler.",
    });
    await user.click(within(dialog).getByRole("button", { name: "Let AI draft from my resume" }));
    const preview = await screen.findByTestId("kw-preview");
    expect(preview).toHaveTextContent(/Reworded bullet/);
    await user.click(within(preview).getByRole("button", { name: "Accept" }));
    await waitFor(() => {
      expect(useWizard.getState().resume?.experience[0]?.bullets[1]).toMatch(/Airflow/);
    });
    expect(score()).toBe("100%");
  });

  it("never calls the model without evidence or attestation", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.type(
      within(dialog).getByLabelText(/What did you actually do/),
      "I used it somewhere",
    );
    expect(within(dialog).getByRole("button", { name: "Add my input" })).toBeDisabled();
    expect(complete).not.toHaveBeenCalled();
  });

  it("skills-only attestation adds the keyword without the model", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.selectOptions(within(dialog).getByLabelText("Where did you do this?"), "skills");
    expect(within(dialog).getByRole("button", { name: "Add to Skills" })).toBeDisabled();
    await user.click(within(dialog).getByLabelText("I have real experience with Spark"));
    await user.click(within(dialog).getByRole("button", { name: "Add to Skills" }));
    await waitFor(() => {
      expect(useWizard.getState().resume?.skills.at(-1)).toEqual({
        category: "Other",
        items: ["Spark"],
      });
    });
    expect(complete).not.toHaveBeenCalled();
    expect(screen.getByText("Spark").closest("li")).toHaveAttribute("data-found", "true");
  });

  it("'I haven't used this' marks an honest gap and shows a project idea, not experience", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(pill("Spark"));
    const dialog = await screen.findByTestId("keyword-dialog");
    await user.click(within(dialog).getByRole("button", { name: /I haven.t used this/ }));
    expect(await screen.findByTestId("kw-skipped")).toBeInTheDocument();
    expect(screen.getByTestId("kw-project-idea")).toHaveTextContent(/Spark Taxi Pipeline/);
    expect(screen.getByTestId("kw-project-idea")).toHaveTextContent(/not on your resume/);
    expect(useWizard.getState().skippedKeywords).toEqual(["Spark"]);
    expect(useWizard.getState().resume?.projects).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("Spark").closest("li")).toHaveAttribute("data-skipped", "true");
    expect(screen.getByTestId("ats-summary")).toHaveTextContent(/1 marked as honest gaps/);
    expect(score()).toBe("43%");
  });

  it("pre-fills the panel with the user's interview answer", async () => {
    const user = userEvent.setup();
    setup();
    useWizard.setState({
      analysis: {
        profile: sampleGeneration.resume,
        job: sampleJob,
        gaps: [],
        questions: [{ id: "kw-1", q: "Spark?", why: "", keywords: ["Spark"] }],
      },
      answers: { "kw-1": "Ran Spark jobs in a hackathon" },
    });
    await user.click(pill("Spark"));
    expect(await screen.findByLabelText(/What did you actually do with Spark/)).toHaveValue(
      "Ran Spark jobs in a hackathon",
    );
  });

  it("Fix all walks through every remaining keyword", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId("fix-all"));
    let dialog = await screen.findByTestId("keyword-dialog");
    expect(within(dialog).getByTestId("kw-position")).toHaveTextContent("Keyword 1 of 2");
    expect(dialog).toHaveTextContent(/Cover .Spark./);
    await user.click(within(dialog).getByRole("button", { name: /I haven.t used this/ }));
    await waitFor(() => {
      expect(screen.getByTestId("kw-position")).toHaveTextContent("Keyword 2 of 2");
    });
    dialog = screen.getByTestId("keyword-dialog");
    expect(dialog).toHaveTextContent(/Cover .Airflow./);
    await user.click(within(dialog).getByRole("button", { name: "Skip for now" }));
    await waitFor(() => {
      expect(screen.queryByTestId("keyword-dialog")).not.toBeInTheDocument();
    });
    expect(useWizard.getState().skippedKeywords).toEqual(["Spark"]);
  });
});
