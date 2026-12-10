import { AnalysisSchema, finalizeAnalysis } from "@resume-forge/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useWizard } from "@/stores/wizard.ts";
import { sampleResume } from "@/test/fixtures.ts";
import { InterviewStep } from "./InterviewStep.tsx";

function setup() {
  useWizard.getState().reset();
  useWizard.getState().setAnalysis(
    finalizeAnalysis(
      AnalysisSchema.parse({
        profile: sampleResume,
        job: {
          title: "DE",
          must_have: ["Python", "AWS", "Azure", "Spark"],
          nice_to_have: ["Airflow", "Rust"],
        },
        // the model asked ONE question, as in the bug report
        questions: [{ id: "q1", q: "Any metrics?" }],
      }),
    ),
  );
  return render(<InterviewStep generating={false} error={null} onRetry={() => undefined} />);
}

const progress = () => within(screen.getByTestId("keyword-progress")).getByRole("status");

beforeEach(() => {
  window.localStorage.clear();
});

describe("InterviewStep", () => {
  it("asks about every uncovered keyword, grouping related ones, even if the model asked once", () => {
    setup();
    const labels = screen.getAllByRole("textbox").map((t) => t.id);
    // AWS+Azure grouped, Spark, Airflow, Rust, plus the model's metrics question
    expect(labels).toHaveLength(5);
    expect(
      screen.getByLabelText(/Which of these have you really used: AWS, Azure/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Have you used Spark/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Have you used Rust/)).toBeInTheDocument();
    expect(progress()).toHaveTextContent("5 keywords left");
  });

  it("counts a keyword as done once answered or skipped", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText(/Have you used Spark/), "Spark jobs at a hackathon");
    expect(progress()).toHaveTextContent("4 keywords left");
    await user.click(screen.getByRole("button", { name: "I have not used Rust" }));
    expect(progress()).toHaveTextContent("3 keywords left");
    expect(screen.getByRole("button", { name: /Rust: marked as a gap/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(useWizard.getState().skippedKeywords).toEqual(["Rust"]);
    await user.click(screen.getByRole("button", { name: /Rust: marked as a gap/ }));
    expect(useWizard.getState().skippedKeywords).toEqual([]);
  });

  it("reports a finished interview", async () => {
    const user = userEvent.setup();
    setup();
    for (const k of ["AWS", "Azure", "Spark", "Airflow", "Rust"]) {
      await user.click(screen.getByRole("button", { name: `I have not used ${k}` }));
    }
    expect(progress()).toHaveTextContent(/Every keyword is dealt with/);
  });
});
