import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StepNav } from "./StepNav.tsx";

describe("StepNav", () => {
  it("renders Back only when a handler is given, and children on the right", async () => {
    const onBack = vi.fn();
    const { rerender } = render(
      <StepNav onBack={onBack}>
        <button type="button">Go</button>
      </StepNav>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
    rerender(<StepNav />);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("keeps the original markup without a note and shows the note when given", () => {
    const { container, rerender } = render(<StepNav onBack={() => undefined} />);
    expect((container.firstChild as HTMLElement).className).toBe(
      "mt-8 flex items-center justify-between gap-3",
    );
    expect(container.querySelector("p")).toBeNull();
    rerender(<StepNav note="This replaces the resume in your editor." />);
    expect(screen.getByText("This replaces the resume in your editor.")).toBeInTheDocument();
  });
});
