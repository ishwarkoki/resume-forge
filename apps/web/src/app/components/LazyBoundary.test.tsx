import { render, screen } from "@testing-library/react";
import { lazy } from "react";
import { describe, expect, it, vi } from "vitest";
import { LazyBoundary } from "./LazyBoundary.tsx";

describe("LazyBoundary", () => {
  it("shows a loading status, then the lazy content", async () => {
    const Later = lazy(() => Promise.resolve({ default: () => <p>Loaded step</p> }));
    render(
      <LazyBoundary>
        <Later />
      </LazyBoundary>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    expect(await screen.findByText("Loaded step")).toBeInTheDocument();
  });

  it("shows a reload alert when the chunk fails to load", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Broken = lazy(() => Promise.reject(new Error("chunk failed")));
    render(
      <LazyBoundary>
        <Broken />
      </LazyBoundary>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/Couldn't load this step/);
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    spy.mockRestore();
  });
});
