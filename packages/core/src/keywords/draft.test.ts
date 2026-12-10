import { describe, expect, it } from "vitest";
import { scoreResume } from "../ats/score.ts";
import { ResumeSchema } from "../schema/resume.ts";
import {
  applyKeywordDraft,
  checkKeywordDraft,
  draftBlockedReason,
  guessPlacement,
  keywordDraftPrompt,
  listPlacements,
  planEvidenceDraft,
} from "./draft.ts";
import { findEvidence, jobContext } from "./evidence.ts";

const resume = ResumeSchema.parse({
  skills: [{ category: "Languages", items: ["Python"] }],
  experience: [
    {
      role: "Data Engineer",
      company: "Acme",
      dates: "2020 - 2024",
      bullets: [
        "Built ETL pipelines in Python processing 2M rows daily.",
        "Scheduled nightly DAG runs with cron and a custom scheduler.",
      ],
    },
  ],
  projects: [{ name: "Taxi Explorer", tech: "Python, Pandas", bullets: ["Charted trips."] }],
});

describe("findEvidence", () => {
  it("finds resume lines that show the skill under another name", () => {
    const ev = findEvidence("Airflow", resume);
    expect(ev[0]?.text).toContain("DAG runs");
    expect(ev[0]?.source).toBe("resume");
    expect(ev[0]?.exact).toBe(false);
  });
  it("finds material the generator dropped (profile and original text)", () => {
    const profile = ResumeSchema.parse({
      experience: [
        { role: "Dev", company: "Old Co", bullets: ["Ran Kubernetes clusters for the team"] },
      ],
    });
    const ev = findEvidence("Kubernetes", resume, {
      profile,
      originalText: "Skills: Kubernetes, Helm\nsomething else",
    });
    expect(ev.map((e) => e.source)).toEqual(expect.arrayContaining(["profile", "original"]));
    expect(ev.every((e) => e.exact)).toBe(true);
  });
  it("returns nothing for a keyword with no support", () => {
    expect(findEvidence("Rust", resume)).toEqual([]);
  });
  it("quotes the job sentence that names the keyword", () => {
    expect(
      jobContext("About us.\nYou will build pipelines with Spark and Airflow on AWS.", "Spark"),
    ).toBe("You will build pipelines with Spark and Airflow on AWS.");
    expect(jobContext("nothing here", "Spark")).toBeNull();
  });
});

describe("draftBlockedReason", () => {
  it("blocks AI drafting without evidence", () => {
    expect(
      draftBlockedReason({ mode: "evidence", evidence: [], note: "", attested: false }),
    ).toMatch(/nothing to draft from/);
  });
  it("needs attestation and a real note for the note path", () => {
    const base = {
      mode: "note" as const,
      evidence: [],
      note: "Used Rust in a side project",
      attested: false,
    };
    expect(draftBlockedReason(base)).toMatch(/Confirm/);
    expect(draftBlockedReason({ ...base, attested: true, note: "yes" })).toMatch(/few words/);
    expect(draftBlockedReason({ ...base, attested: true })).toBeNull();
  });
  it("allows an evidence draft", () => {
    const evidence = findEvidence("Airflow", resume);
    expect(
      draftBlockedReason({ mode: "evidence", evidence, note: "", attested: false }),
    ).toBeNull();
  });
});

describe("planEvidenceDraft + applyKeywordDraft", () => {
  it("rewrites the bullet that already shows the skill", () => {
    const ev = findEvidence("Airflow", resume);
    const plan = planEvidenceDraft(resume, ev);
    expect(plan?.target).toEqual({ kind: "rewrite", section: "experience", entry: 0, bullet: 1 });
    const next = applyKeywordDraft(
      resume,
      plan?.target ?? { kind: "add_skill" },
      "Scheduled nightly DAG runs with Airflow, cron and a custom scheduler.",
      "Airflow",
    );
    expect(next?.experience[0]?.bullets[1]).toContain("Airflow");
    expect(resume.experience[0]?.bullets[1]).not.toContain("Airflow");
    expect(scoreResume(next ?? resume, { must_have: ["Airflow"], nice_to_have: [] }).score).toBe(
      100,
    );
  });
  it("adds a bullet to the role the evidence belongs to when it is not a resume bullet", () => {
    const plan = planEvidenceDraft(resume, [
      { text: "Used Kubernetes at Acme as Data Engineer", source: "original", exact: true },
    ]);
    expect(plan?.target).toEqual({ kind: "add_bullet", section: "experience", entry: 0 });
  });
  it("lists placements and guesses by overlap", () => {
    expect(listPlacements(resume).map((p) => p.label)).toEqual([
      "Data Engineer at Acme",
      "Taxi Explorer",
    ]);
    expect(guessPlacement(resume, "pandas charts of taxi trips")?.id).toBe("projects.0");
  });
  it("adds a skill into one Other group and never duplicates the group", () => {
    const a = applyKeywordDraft(resume, { kind: "add_skill" }, "", "Spark");
    const b = a && applyKeywordDraft(a, { kind: "add_skill" }, "", "Kafka");
    expect(b?.skills.at(-1)).toEqual({ category: "Other", items: ["Spark", "Kafka"] });
  });
  it("returns null when the target is gone", () => {
    expect(
      applyKeywordDraft(
        resume,
        { kind: "rewrite", section: "experience", entry: 5, bullet: 0 },
        "x",
        "k",
      ),
    ).toBeNull();
  });
});

describe("checkKeywordDraft (truthfulness guard)", () => {
  const sources = ["Scheduled nightly DAG runs with cron and a custom scheduler."];
  const check = (draft: string, extra: Partial<Parameters<typeof checkKeywordDraft>[0]> = {}) =>
    checkKeywordDraft({
      keyword: "Airflow",
      draft,
      sources,
      original: sources[0],
      context: "Data Engineer Acme",
      ...extra,
    });

  it("accepts a reword that only adds the keyword", () => {
    expect(check("Scheduled nightly DAG runs with Airflow, cron and a custom scheduler.").ok).toBe(
      true,
    );
  });
  it("rejects a draft without the keyword", () => {
    expect(check("Scheduled nightly DAG runs with cron.")).toMatchObject({ ok: false });
  });
  it("rejects invented numbers", () => {
    expect(
      check("Scheduled 40 nightly DAG runs with Airflow, cron and a scheduler."),
    ).toMatchObject({
      ok: false,
      reason: "Added the number 40.",
    });
  });
  it("rejects invented tools and employers", () => {
    expect(
      check("Scheduled nightly DAG runs with Airflow, cron and a custom scheduler at Google."),
    ).toMatchObject({
      ok: false,
      reason: 'Added "google".',
    });
    expect(
      check("Scheduled nightly DAG runs with Airflow, Kubernetes and a custom scheduler."),
    ).toMatchObject({
      ok: false,
    });
  });
  it("rejects outcome and rank claims the sources do not make", () => {
    expect(
      check("Scheduled nightly DAG runs with Airflow and led the platform team."),
    ).toMatchObject({ ok: false });
    expect(check("Expert in Airflow, scheduled nightly DAG runs with cron.")).toMatchObject({
      ok: false,
    });
    expect(check("Improved reliability of nightly DAG runs with Airflow and cron.")).toMatchObject({
      ok: false,
    });
  });
  it("rejects a reword that drops a fact of the original", () => {
    const original = "Built ETL pipelines in Python processing 2M rows daily.";
    expect(
      checkKeywordDraft({
        keyword: "Airflow",
        draft: "Built ETL pipelines with Airflow processing rows daily.",
        sources: [original],
        original,
      }),
    ).toMatchObject({ ok: false });
  });
  it("rejects wording that is mostly new", () => {
    expect(
      check(
        "Orchestrated sophisticated heterogeneous workflows through Airflow ecosystems seamlessly.",
      ),
    ).toMatchObject({ ok: false });
  });
  it("rejects bad format", () => {
    expect(check("")).toMatchObject({ ok: false });
    expect(check("- Scheduled DAG runs with Airflow")).toMatchObject({ ok: false });
    expect(check("I scheduled DAG runs with Airflow")).toMatchObject({ ok: false });
    expect(check("Scheduled DAG runs\nwith Airflow")).toMatchObject({ ok: false });
  });
  it("polishes a user's note without adding anything", () => {
    const note = "used airflow in a side project to schedule taxi data loads";
    const ok = checkKeywordDraft({
      keyword: "Airflow",
      sources: [note],
      draft: "Used Airflow in a side project to schedule taxi data loads.",
    });
    expect(ok.ok).toBe(true);
    expect(
      checkKeywordDraft({
        keyword: "Airflow",
        sources: [note],
        draft: "Used Airflow in production to schedule 500 taxi data loads at Uber.",
      }).ok,
    ).toBe(false);
  });
});

describe("keywordDraftPrompt", () => {
  it("passes only the sources and the line to reword", () => {
    const { system, user } = keywordDraftPrompt({
      keyword: "Airflow",
      job: { title: "Senior DE", company: "Acme" },
      sources: ["a source"],
      original: "line",
    });
    expect(system).toContain("ONLY the facts in SOURCE");
    expect(user).toContain("KEYWORD: Airflow");
    expect(user).toContain("- a source");
    expect(user).toContain("REWORD: line");
  });
});
