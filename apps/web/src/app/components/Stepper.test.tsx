import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Stepper } from "./Stepper.tsx";

describe("Stepper", () => {
  it("shows the tailor labels by default", () => {
    render(<Stepper current="resume" allowed={(s) => s === "resume"} onSelect={() => undefined} />);
    expect(screen.getByRole("button", { name: /Step 2: Job/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Step 5: Editor/ })).toBeInTheDocument();
  });

  it("shows the build labels and selects allowed steps", async () => {
    const onSelect = vi.fn();
    render(
      <Stepper
        track="build"
        current="sections"
        allowed={(s) => s !== "review" && s !== "editor"}
        onSelect={onSelect}
      />,
    );
    for (const n of ["Notes", "Sections", "AI key", "Review", "Editor"]) {
      expect(screen.getByRole("button", { name: new RegExp(n) })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /Step 2: Sections/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("button", { name: /Step 4: Review/ })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole("button", { name: /Step 1: Notes \(done\)/ }));
    expect(onSelect).toHaveBeenCalledWith("notes");
  });
});
