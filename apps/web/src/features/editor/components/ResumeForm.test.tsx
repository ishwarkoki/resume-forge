import { ResumeSchema } from "@resume-forge/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { sampleGeneration, sampleJob } from "@/test/fixtures.ts";
import { useWizard } from "@/stores/wizard.ts";
import { ResumeForm } from "./ResumeForm.tsx";

function setup() {
  useWizard.getState().reset();
  const base = sampleGeneration.resume;
  const resume = ResumeSchema.parse({
    ...base,
    experience: [
      ...base.experience,
      { role: "Analyst", company: "Difference Co", location: "", dates: "2018", bullets: ["a"] },
    ],
  });
  useWizard.getState().setGeneration({ ...sampleGeneration, resume }, sampleJob);
  return render(<ResumeForm />);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("ResumeForm reordering", () => {
  it("moves a section up and persists the order", async () => {
    const user = userEvent.setup();
    setup();
    const before = useWizard.getState().layout.order;
    expect(before.indexOf("education")).toBeGreaterThan(before.indexOf("projects"));
    await user.click(screen.getByRole("button", { name: "Move Education up" }));
    const after = useWizard.getState().layout.order;
    expect(after.indexOf("education")).toBe(before.indexOf("education") - 1);
    expect(after.indexOf("education")).toBeLessThan(after.indexOf("projects"));
  });

  it("disables moving the first section up and the last section down", () => {
    setup();
    const { order } = useWizard.getState().layout;
    const first = order[0] === "summary" ? "Summary" : "";
    expect(first).toBe("Summary");
    expect(screen.getByRole("button", { name: "Move Summary up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Certifications down" })).toBeDisabled();
  });

  it("hides a section (inputs disappear, content kept) and shows it again", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByLabelText("Role 1 title")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide Experience from resume" }));
    expect(useWizard.getState().layout.hidden).toContain("experience");
    expect(screen.queryByLabelText("Role 1 title")).not.toBeInTheDocument();
    expect(screen.getByText("Not in resume")).toBeInTheDocument();
    expect(useWizard.getState().resume?.experience).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Show Experience on resume" }));
    expect(useWizard.getState().layout.hidden).not.toContain("experience");
    expect(screen.getByLabelText("Role 1 title")).toHaveValue("Data Engineer");
  });

  it("keeps a hidden section movable", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Hide Education from resume" }));
    const before = useWizard.getState().layout.order.indexOf("education");
    await user.click(screen.getByRole("button", { name: "Move Education up" }));
    expect(useWizard.getState().layout.order.indexOf("education")).toBe(before - 1);
  });

  it("reorders entries inside a section", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByRole("button", { name: "Move role 1 up" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move role 2 up" }));
    const roles = useWizard.getState().resume?.experience.map((e) => e.role);
    expect(roles).toEqual(["Analyst", "Data Engineer"]);
    expect(screen.getByLabelText("Role 1 title")).toHaveValue("Analyst");
  });
});

describe("ResumeForm certifications", () => {
  const certs = (): string[] | undefined => useWizard.getState().resume?.certifications;

  it("adds, edits, reorders and removes certifications", async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.queryByLabelText("Certification 1")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add certification" }));
    await user.type(screen.getByLabelText("Certification 1"), "AWS Cloud Practitioner");
    await user.click(screen.getByRole("button", { name: "Add certification" }));
    await user.type(screen.getByLabelText("Certification 2"), "CKA");
    expect(certs()).toEqual(["AWS Cloud Practitioner", "CKA"]);

    await user.click(screen.getByRole("button", { name: "Move certification 2 up" }));
    expect(certs()).toEqual(["CKA", "AWS Cloud Practitioner"]);
    expect(screen.getByLabelText("Certification 1")).toHaveValue("CKA");

    await user.click(screen.getByRole("button", { name: "Remove certification 1" }));
    expect(certs()).toEqual(["AWS Cloud Practitioner"]);
    expect(screen.getByLabelText("Certification 1")).toHaveValue("AWS Cloud Practitioner");
  });

  it("shows existing certifications from a generated resume", () => {
    useWizard.getState().reset();
    const resume = ResumeSchema.parse({ ...sampleGeneration.resume, certifications: ["PMP"] });
    useWizard.getState().setGeneration({ ...sampleGeneration, resume }, sampleJob);
    render(<ResumeForm />);
    expect(screen.getByLabelText("Certification 1")).toHaveValue("PMP");
  });
});
