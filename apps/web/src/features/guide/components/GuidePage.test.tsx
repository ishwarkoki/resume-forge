import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { GuidePage } from "./GuidePage.tsx";

describe("GuidePage build section", () => {
  it("explains building from notes and links to /build and the key instructions", () => {
    render(
      <MemoryRouter>
        <GuidePage />
      </MemoryRouter>,
    );
    const h = screen.getByRole("heading", { level: 2, name: /Build one from your notes/ });
    expect(h).toBeInTheDocument();
    for (const n of ["Notes.", "Sections.", "AI key.", "Review.", "Editor."]) {
      expect(screen.getByText(new RegExp(`\\d\\. ${n.replace(".", "\\.")}`))).toBeInTheDocument();
    }
    expect(screen.getByText(/Write it myself/, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Build a resume from my notes/ })).toHaveAttribute(
      "href",
      "/build",
    );
    expect(screen.getByRole("link", { name: "how to get a key" })).toHaveAttribute(
      "href",
      "#free-title",
    );
  });
});
