import { ResumeSchema } from "@resume-forge/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { sectionFieldId, useFocusRequest } from "@/stores/focus.ts";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { useWizard } from "@/stores/wizard.ts";
import { ResumeForm } from "./ResumeForm.tsx";

function setup() {
  useWizard.getState().reset();
  useFocusRequest.setState({ request: null, bridge: null });
  const resume = ResumeSchema.parse({
    ...sampleGeneration.resume,
    experience: [
      {
        role: "Data Engineer",
        company: "Analytical Engines Ltd",
        bullets: ["First bullet.", "Second bullet here.", "Third bullet."],
      },
    ],
  });
  useWizard.getState().setGeneration({ ...sampleGeneration, resume }, sampleJob);
  return render(<ResumeForm />);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("ResumeForm focus requests", () => {
  it("focuses the field, selects only the requested bullet line and flashes it", async () => {
    setup();
    act(() => {
      useFocusRequest.getState().requestFocus("experience.0.bullets", 1);
    });
    const box = screen.getByLabelText<HTMLTextAreaElement>(/Role 1 bullets/);
    await waitFor(() => {
      expect(box).toHaveFocus();
    });
    expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe("Second bullet here.");
    expect(box).toHaveClass("field-flash");
    expect(useFocusRequest.getState().request).toBeNull();
  });

  it("shows a hidden section again before focusing its field", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Hide Experience from resume" }));
    expect(screen.queryByLabelText(/Role 1 bullets/)).not.toBeInTheDocument();
    act(() => {
      useFocusRequest.getState().requestFocus("experience.0.bullets", 0);
    });
    await waitFor(() => {
      expect(screen.getByLabelText(/Role 1 bullets/)).toHaveFocus();
    });
    expect(useWizard.getState().layout.hidden).not.toContain("experience");
  });

  it("bridge replaces one bullet line and the summary without remounting the form", async () => {
    setup();
    const box = screen.getByLabelText<HTMLTextAreaElement>(/Role 1 bullets/);
    const bridge = useFocusRequest.getState().bridge;
    act(() => {
      expect(bridge?.applyText("experience.0.bullets", 1, "Reworded.", "Second bullet here.")).toBe(
        true,
      );
      expect(bridge?.applyText("summary", undefined, "A new summary.")).toBe(true);
      expect(bridge?.applyText("experience.0.bullets", 9, "x", "does not exist")).toBe(false);
    });
    expect(screen.getByLabelText(/Role 1 bullets/)).toBe(box);
    expect(box.value).toBe("First bullet.\nReworded.\nThird bullet.");
    await waitFor(() => {
      expect(useWizard.getState().resume?.experience[0]?.bullets[1]).toBe("Reworded.");
    });
    expect(useWizard.getState().resume?.summary).toBe("A new summary.");
  });
});

describe("ResumeForm section requests", () => {
  it("focuses and flashes a section card, unhiding it first", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Hide Experience from resume" }));
    act(() => {
      useFocusRequest.getState().requestFocus(sectionFieldId("experience"));
    });
    const card = document.getElementById("section-experience");
    await waitFor(() => {
      expect(card).toHaveFocus();
    });
    expect(card).toHaveClass("field-flash");
    expect(useWizard.getState().layout.hidden).not.toContain("experience");
  });
});
