import { describe, expect, it } from "vitest";
import { ResumeSchema } from "../schema/resume.ts";
import {
  applyTightenEdits,
  buildTightenUser,
  checkRewrite,
  collectTightenTargets,
  extractFacts,
  TightenResponseSchema,
  vetTightenEdits,
} from "./tighten.ts";

describe("extractFacts", () => {
  it("finds numbers, money, percentages and ranges", () => {
    const f = extractFacts("Cut costs 18% and saved $1,200 over 2020-2024 for 2.5M users");
    expect([...f.numbers].sort()).toEqual(["$1200", "18%", "2.5m", "2020", "2024"].sort());
  });
  it("finds tools, acronyms and mid-sentence proper nouns but not the first word", () => {
    const f = extractFacts("Built ETL pipelines in C++, Node.js and PySpark at Acme on S3");
    expect([...f.names].sort()).toEqual(["acme", "c++", "etl", "node.js", "pyspark", "s3"].sort());
    expect(f.names.has("built")).toBe(false);
  });
  it("treats .NET and C# as names", () => {
    const f = extractFacts("Wrote services in C# and .NET");
    expect(f.names.has("c#")).toBe(true);
    expect(f.names.has(".net")).toBe(true);
  });
});

describe("checkRewrite", () => {
  it("accepts a shorter line with every fact kept", () => {
    expect(
      checkRewrite(
        "Responsible for building ETL pipelines in Python that processed 2M rows daily",
        "Built Python ETL pipelines processing 2M rows daily",
      ),
    ).toEqual({ ok: true });
  });
  it("accepts a proper noun moving to the start of the line", () => {
    expect(
      checkRewrite(
        "Python scripts were written to automate weekly reports",
        "Automated weekly reports with Python",
      ),
    ).toEqual({ ok: true });
  });
  it("rejects a dropped number or tool", () => {
    expect(
      checkRewrite("Cut cloud costs 18% using Terraform", "Cut cloud costs using Terraform").ok,
    ).toBe(false);
    expect(checkRewrite("Cut cloud costs 18% using Terraform", "Cut cloud costs 18%").ok).toBe(
      false,
    );
  });
  it("rejects an added number or tool", () => {
    expect(
      checkRewrite(
        "Built data pipelines for the analytics team",
        "Built Spark pipelines for analytics",
      ).ok,
    ).toBe(false);
    expect(
      checkRewrite("Improved the build process for the whole team", "Improved build speed 30%").ok,
    ).toBe(false);
  });
  it("conservatively rejects re-spelled numbers", () => {
    expect(
      checkRewrite("Grew revenue by 40% across the whole region", "Grew revenue 40 percent").ok,
    ).toBe(false);
    expect(
      checkRewrite("Served 2M customers every single month", "Served 2 million customers monthly")
        .ok,
    ).toBe(false);
  });
  it("rejects empty, longer, equal-length and wrapped output", () => {
    expect(checkRewrite("Built things", "").ok).toBe(false);
    expect(checkRewrite("Built it", "Built it all very well").ok).toBe(false);
    expect(checkRewrite("Built the thing today", "Built the thing today").ok).toBe(false);
    expect(checkRewrite("Responsible for building the thing", '"Built the thing"').ok).toBe(false);
    expect(checkRewrite("Responsible for building the thing", "- Built the thing").ok).toBe(false);
    expect(checkRewrite("Responsible for building the thing", "**Built** the thing").ok).toBe(
      false,
    );
  });
  it("keeps Node.js as one fact", () => {
    expect(
      checkRewrite(
        "Was responsible for maintaining Node.js services",
        "Maintained Node.js services",
      ),
    ).toEqual({ ok: true });
    expect(
      checkRewrite("Was responsible for maintaining Node.js services", "Maintained Node services")
        .ok,
    ).toBe(false);
  });
});

const resume = ResumeSchema.parse({
  summary: "Engineer who builds reliable pipelines.",
  experience: [
    { role: "Dev", company: "Acme", bullets: ["a one", "a two", " "] },
    { role: "Dev2", company: "Beta", bullets: ["b one"] },
  ],
  projects: [{ name: "P", bullets: ["p one"] }],
});

describe("collectTightenTargets", () => {
  it("lists summary and non-blank bullets with stable ids", () => {
    expect(collectTightenTargets(resume).map((t) => t.id)).toEqual([
      "summary",
      "experience.0.bullets.0",
      "experience.0.bullets.1",
      "experience.1.bullets.0",
      "projects.0.bullets.0",
    ]);
  });
});

describe("applyTightenEdits", () => {
  it("applies known ids immutably and ignores unknown ones", () => {
    const next = applyTightenEdits(resume, [
      { id: "summary", text: "S" },
      { id: "experience.1.bullets.0", text: "B" },
      { id: "projects.0.bullets.0", text: "P" },
      { id: "experience.9.bullets.0", text: "nope" },
      { id: "experience.0.bullets.7", text: "nope" },
      { id: "garbage", text: "nope" },
    ]);
    expect(next.summary).toBe("S");
    expect(next.experience[1]?.bullets).toEqual(["B"]);
    expect(next.experience[0]?.bullets).toEqual(["a one", "a two", " "]);
    expect(next.projects[0]?.bullets).toEqual(["P"]);
    expect(resume.summary).toBe("Engineer who builds reliable pipelines.");
    expect(resume.experience[1]?.bullets).toEqual(["b one"]);
  });
});

describe("schema and prompt", () => {
  it("parses leniently", () => {
    expect(TightenResponseSchema.parse({}).edits).toEqual([]);
    expect(
      TightenResponseSchema.parse({ edits: [{ id: "summary", text: "x" }] }).edits,
    ).toHaveLength(1);
  });
  it("includes lines and optional job keywords", () => {
    const targets = collectTightenTargets(resume);
    expect(buildTightenUser(targets)).toContain("experience.0.bullets.0");
    expect(buildTightenUser(targets)).not.toContain("JOB KEYWORDS");
    const job = { company: "A", title: "T", must_have: ["Spark"], nice_to_have: [] };
    expect(buildTightenUser(targets, job)).toContain("Spark");
  });
});

describe("vetTightenEdits", () => {
  const targets = [
    { id: "a", text: "Responsible for building ETL pipelines in Python", kind: "bullet" as const },
    { id: "b", text: "Cut cloud costs 18% using Terraform", kind: "bullet" as const },
  ];
  it("keeps good edits and counts every rejected one", () => {
    const r = vetTightenEdits(targets, [
      { id: "a", text: "Built ETL pipelines in Python" },
      { id: "b", text: "Cut cloud costs using Terraform" },
      { id: "zzz", text: "Whatever" },
      { id: "a", text: "Built ETL Python pipelines" },
    ]);
    expect(r.accepted).toEqual([
      { id: "a", before: targets[0]?.text, after: "Built ETL pipelines in Python" },
    ]);
    expect(r.dropped).toBe(3);
  });
});
