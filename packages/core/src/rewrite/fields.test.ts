import { describe, expect, it } from "vitest";
import { ResumeSchema } from "../schema/resume.ts";
import {
  buildContactIndex,
  buildFieldIndex,
  matchContact,
  matchSelection,
  sectionFromHeading,
} from "./fields.ts";

const resume = ResumeSchema.parse({
  summary: "Backend engineer who ships reliable data services.",
  skills: [
    { category: "Languages", items: ["Python", "TypeScript"] },
    { category: "", items: [] },
  ],
  experience: [
    { role: "", company: "", location: "", dates: "", bullets: [""] },
    {
      role: "Engineer",
      company: "Acme",
      location: "Austin, TX",
      dates: "2020 - 2022",
      bullets: [
        "Built an ingestion pipeline processing 2M events per day across several regions with retries",
        "Shared bullet: improved on-call runbooks for the platform team",
        "Cut deploy time by 40% by parallelising the “build” stage – saving hours weekly",
      ],
    },
    {
      role: "Developer",
      company: "Globex",
      location: "",
      dates: "2018 - 2020",
      bullets: ["Shared bullet: improved on-call runbooks for the platform team"],
    },
  ],
  projects: [
    {
      name: "Forge",
      tech: "React, Zod",
      dates: "",
      link: "",
      bullets: ["Designed a schema-first resume editor with live PDF preview"],
    },
  ],
  education: [
    {
      school: "State University",
      degree: "BSc Computer Science",
      location: "",
      dates: "2014 - 2018",
      details: "",
    },
  ],
  certifications: ["AWS Cloud Practitioner"],
});

const index = buildFieldIndex(resume);
const find = (id: string, line?: number) => index.find((c) => c.fieldId === id && c.line === line);

describe("buildFieldIndex", () => {
  it("keeps original indexes and skips blank entries", () => {
    expect(index.some((c) => c.fieldId.startsWith("experience.0."))).toBe(false);
    expect(find("experience.1.company")?.text).toBe("Acme");
    expect(find("experience.1.bullets", 2)?.kind).toBe("bullet");
    expect(find("experience.2.bullets", 0)?.section).toBe("experience");
  });
  it("classifies kinds and builds skills/cert fields", () => {
    expect(find("summary")?.kind).toBe("summary");
    expect(find("skills.0.items")).toMatchObject({
      kind: "fact",
      text: "Languages: Python, TypeScript",
    });
    expect(index.some((c) => c.fieldId === "skills.1.items")).toBe(false);
    expect(find("certifications.0")?.kind).toBe("fact");
    expect(find("projects.0.tech")?.kind).toBe("fact");
    expect(find("projects.0.bullets", 0)?.kind).toBe("bullet");
  });
});

describe("sectionFromHeading", () => {
  it("matches uppercase titles and the Technical Skills alias", () => {
    expect(sectionFromHeading("EXPERIENCE")).toBe("experience");
    expect(sectionFromHeading("Technical Skills")).toBe("skills");
    expect(sectionFromHeading("  CERTIFICATIONS ")).toBe("certifications");
    expect(sectionFromHeading("Hobbies")).toBeNull();
  });
  it("reads letter-spaced headings from the Modern and Deedy templates", () => {
    expect(sectionFromHeading("E X P E R I E N C E")).toBe("experience");
    expect(sectionFromHeading("S U M M A RY")).toBe("summary");
    expect(sectionFromHeading("T E C H N I C A L S K I L L S")).toBe("skills");
    expect(sectionFromHeading("S K I L L S")).toBe("skills");
    expect(sectionFromHeading("E D U C A T I O N")).toBe("education");
  });
});

describe("matchContact", () => {
  const contacts = buildContactIndex({
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "555-0100",
    location: "London",
    links: [{ label: "GitHub", url: "https://github.com/ada" }],
  });
  it("maps header pieces to their contact fields", () => {
    expect(matchContact(contacts, "Ada Lovelace")).toBe("basics.name");
    expect(matchContact(contacts, "ada@example.com")).toBe("basics.email");
    expect(matchContact(contacts, "555-0100")).toBe("basics.phone");
    expect(matchContact(contacts, "London")).toBe("basics.location");
    expect(matchContact(contacts, "GitHub")).toBe("basics.links.0.label");
    expect(matchContact(contacts, "github.com/ada")).toBe("basics.links.0.url");
    expect(matchContact(contacts, "ada")).toBe("basics.links.0.url");
  });
  it("returns null for separators and unknown text", () => {
    expect(matchContact(contacts, "·")).toBeNull();
    expect(matchContact(contacts, "Paris")).toBeNull();
  });
});

describe("matchSelection", () => {
  it("matches one wrapped line of a bullet", () => {
    const m = matchSelection(index, "events per day across several");
    expect(m).toMatchObject({ fieldId: "experience.1.bullets", line: 0 });
  });
  it("matches the whole bullet, with a glyph and line breaks", () => {
    const m = matchSelection(
      index,
      "• Built an ingestion pipeline processing 2M events\nper day across several regions with retries",
    );
    expect(m).toMatchObject({ fieldId: "experience.1.bullets", line: 0 });
  });
  it("joins hyphenated line breaks", () => {
    const m = matchSelection(
      index,
      "Designed a schema-\nfirst resume editor with live PDF preview",
    );
    expect(m?.fieldId).toBe("projects.0.bullets");
  });
  it("ignores smart quote and dash differences", () => {
    const m = matchSelection(index, 'by parallelising the "build" stage - saving hours');
    expect(m).toMatchObject({ fieldId: "experience.1.bullets", line: 2 });
  });
  it("breaks duplicate-bullet ties with the section, and is null otherwise", () => {
    const sel = "improved on-call runbooks for the platform team";
    expect(matchSelection(index, sel)).toBeNull();
    const dup = matchSelection(index, sel, { section: "experience" });
    expect(dup).toBeNull(); // both roles are experience: still ambiguous
    const other = buildFieldIndex(
      ResumeSchema.parse({
        experience: [{ role: "A", company: "B", bullets: ["Wrote the runbooks nobody read"] }],
        projects: [{ name: "P", bullets: ["Wrote the runbooks nobody read"] }],
      }),
    );
    expect(matchSelection(other, "wrote the runbooks nobody read")).toBeNull();
    expect(
      matchSelection(other, "wrote the runbooks nobody read", { section: "projects" }),
    ).toMatchObject({
      fieldId: "projects.0.bullets",
    });
  });
  it("matches uppercase text, skills lines and fact fields", () => {
    expect(matchSelection(index, "BACKEND ENGINEER WHO SHIPS")?.fieldId).toBe("summary");
    expect(matchSelection(index, "Languages: Python, TypeScript")?.fieldId).toBe("skills.0.items");
    expect(matchSelection(index, "Languages\nPython, TypeScript")?.fieldId).toBe("skills.0.items");
    expect(matchSelection(index, "AWS Cloud Practitioner")?.fieldId).toBe("certifications.0");
    expect(matchSelection(index, "Austin, TX")?.fieldId).toBe("experience.1.location");
  });
  it("returns null for short or unknown selections", () => {
    expect(matchSelection(index, "at")).toBeNull();
    expect(matchSelection(index, "  ")).toBeNull();
    expect(matchSelection(index, "completely unrelated words that are nowhere")).toBeNull();
  });
  it("falls back to token overlap when clearly best", () => {
    const m = matchSelection(
      index,
      "Built ingestion pipeline processing 2M events day regions retries",
    );
    expect(m).toMatchObject({ fieldId: "experience.1.bullets", line: 0 });
  });
  it("is null for a word shared by several fields", () => {
    expect(matchSelection(index, "bullet")).toBeNull();
  });
});
