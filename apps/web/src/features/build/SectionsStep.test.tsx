import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useBuild } from "@/stores/build.ts";
import { useWizard } from "@/stores/wizard.ts";
import { SectionsStep } from "./SectionsStep.tsx";

beforeEach(() => {
  window.localStorage.clear();
  useBuild.getState().reset();
  useWizard.getState().reset();
  useWizard.getState().setTrack("build");
  useBuild.getState().setNotes("n".repeat(80));
  useWizard.getState().setStep("sections");
});

describe("SectionsStep", () => {
  it("starts on Experienced and switches presets", async () => {
    const user = userEvent.setup();
    render(<SectionsStep />);
    expect(screen.getByRole("radio", { name: /^Experienced/ })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: /^Student or new grad/ }));
    expect(useBuild.getState().preset).toBe("student");
    expect(useBuild.getState().order[0]).toBe("education");
  });

  it("moves a section, keeps focus on its button and announces it; editing makes it custom", async () => {
    const user = userEvent.setup();
    render(<SectionsStep />);
    const before = useBuild.getState().order.indexOf("education");
    const up = screen.getByRole("button", { name: "Move Education up" });
    await user.click(up);
    expect(useBuild.getState().order.indexOf("education")).toBe(before - 1);
    expect(screen.getByRole("button", { name: "Move Education up" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(`Education moved to position ${before}`);
    expect(useBuild.getState().preset).toBe("custom");
    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("disables Up on the first row and Down on the last", () => {
    render(<SectionsStep />);
    const order = useBuild.getState().order;
    expect(screen.getByRole("button", { name: `Move ${titleOf(order[0])} up` })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: `Move ${titleOf(order.at(-1))} down` }),
    ).toBeDisabled();
  });

  it("hides a section with its checkbox", async () => {
    const user = userEvent.setup();
    render(<SectionsStep />);
    await user.click(screen.getByRole("checkbox", { name: "Skills" }));
    expect(useBuild.getState().hidden).toContain("skills");
  });

  it("blocks Next for a 1-29 character job posting and says why", async () => {
    const user = userEvent.setup();
    render(<SectionsStep />);
    await user.click(screen.getByText("Aiming at a specific job? (optional)"));
    const box = screen.getByLabelText("Job posting (optional)");
    expect(screen.getByRole("button", { name: /Next/ })).toBeEnabled();
    await user.type(box, "Short posting");
    expect(screen.getByText("Paste the full posting, or clear this box.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
    await user.clear(box);
    expect(screen.getByRole("button", { name: /Next/ })).toBeEnabled();
  });
});

function titleOf(id: string | undefined): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : "";
}
