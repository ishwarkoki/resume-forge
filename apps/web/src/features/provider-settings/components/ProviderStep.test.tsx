import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "@/stores/settings.ts";
import { ProviderStep } from "./ProviderStep.tsx";

function renderStep() {
  return render(
    <MemoryRouter>
      <ProviderStep />
    </MemoryRouter>,
  );
}

describe("ProviderStep defaults", () => {
  beforeEach(() => {
    useSettings.getState().resetAll();
  });

  it("starts on Groq with the empty model field showing the default as placeholder", () => {
    renderStep();
    expect(screen.getByLabelText("Provider")).toHaveTextContent("Groq");
    const model = screen.getByLabelText("Model (optional)");
    expect(model).toHaveValue("");
    expect(model).toHaveAttribute("placeholder", "openai/gpt-oss-120b");
    expect(screen.getByText(/Leave empty to use openai\/gpt-oss-120b/)).toBeInTheDocument();
  });

  it("shows the Gemini default, the strict-limits label and the limits text for Gemini", () => {
    useSettings.getState().setProvider("gemini");
    renderStep();
    expect(screen.getByLabelText("Model (optional)")).toHaveAttribute(
      "placeholder",
      "gemini-3.5-flash-lite",
    );
    expect(screen.getByText("Strict limits")).toBeInTheDocument();
    expect(screen.getByText(/Expect 429 rate-limit errors/)).toBeInTheDocument();
  });
});
