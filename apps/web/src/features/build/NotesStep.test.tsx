import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";
import { NotesStep } from "./NotesStep.tsx";

function setup() {
  return render(
    <MemoryRouter>
      <NotesStep />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  useBuild.getState().reset();
  useWizard.getState().reset();
  useWizard.getState().setTrack("build");
});

describe("NotesStep", () => {
  it("asks for at least 50 characters and keeps Next disabled until then", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByText(/Add at least 50 characters/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
    await user.type(screen.getByLabelText("Your notes"), "x".repeat(50));
    expect(screen.getByText(/50 characters\. Messy is fine\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next/ })).toBeEnabled();
  });

  it("inserts an outline only while the notes are empty", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Insert an outline/ }));
    expect(useBuild.getState().notes).toContain("Jobs and internships");
    expect(screen.queryByRole("button", { name: /Insert an outline/ })).not.toBeInTheDocument();
  });

  it("offers an example, a privacy line and the way back to the tailor track", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByText("See an example")).toBeInTheDocument();
    expect(screen.getByText(/never leave your browser/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Tailor it instead/ }));
    expect(useWizard.getState().track).toBe("tailor");
  });

  it("moves to Sections", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText("Your notes"), "y".repeat(60));
    await user.click(screen.getByRole("button", { name: /Next/ }));
    expect(useWizard.getState().step).toBe("sections");
  });
});
