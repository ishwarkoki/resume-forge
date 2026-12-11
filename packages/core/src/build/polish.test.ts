import { describe, expect, it } from "vitest";
import { ResumeSchema, type Job, type Resume } from "../schema/resume.ts";
import {
  POLISH_SYSTEM,
  buildPolishMaterial,
  checkPolishedLine,
  collectPolishTargets,
  finishPolish,
  polishPrompt,
  vetCoverLetter,
  vetSkills,
  type PolishTarget,
} from "./polish.ts";
import { PolishResponseSchema, type NoteQuestion } from "./types.ts";

const NOTES = `Jane Rivera, jane@example.com
Barista at Blue Bottle Coffee, summer 2023
- trained new hires on the espresso machine
- helped with inventory counts
Freelance web dev
- built a booking site for a salon using React and Node.js
Project: Weather Dash (Python, Flask)
- shows forecasts for my city
UT Austin, BS in Computer Science, May 2025
Skills: Python, React, SQL, Git`;

const profile: Resume = ResumeSchema.parse({
  basics: { name: "Jane Rivera", email: "jane@example.com" },
  summary: "Student who builds web apps.",
  skills: [{ category: "Tech", items: ["Python", "React", "SQL", "Git"] }],
  experience: [
    {
      role: "Barista",
      company: "Blue Bottle Coffee",
      dates: "summer 2023",
      bullets: ["trained new hires on the espresso machine", "helped with inventory counts"],
    },
    {
      role: "Freelance web dev",
      bullets: ["built a booking site for a salon using React and Node.js"],
    },
  ],
  projects: [
    { name: "Weather Dash", tech: "Python, Flask", bullets: ["shows forecasts for my city"] },
  ],
  education: [{ school: "UT Austin", degree: "BS in Computer Science", dates: "May 2025" }],
});

const job: Job = {
  company: "Acme",
  title: "Frontend Engineer",
  must_have: ["React", "Kubernetes"],
  nice_to_have: [],
};

const material = (over: Partial<Parameters<typeof buildPolishMaterial>[0]> = {}) =>
  buildPolishMaterial({
    notes: NOTES,
    profile,
    questions: [],
    keywordQuestions: [],
    answers: {},
    skippedKeywords: [],
    ...over,
  });

const targets = collectPolishTargets(profile, { summary: true, removed: [] });
const target = (id: string): PolishTarget => {
  const t = targets.find((x) => x.id === id);
  if (!t) throw new Error(id);
  return t;
};

describe("schemas and prompt", () => {
  it("PolishResponseSchema parses {}", () => {
    expect(PolishResponseSchema.parse({})).toEqual({
      edits: [],
      summary: "",
      skills: [],
      cover_letter: null,
    });
  });
  it("starts with the marker sentence and avoids the other prompts' markers", () => {
    expect(
      POLISH_SYSTEM.startsWith("You polish resume lines written from a person's own notes."),
    ).toBe(true);
    expect(POLISH_SYSTEM).not.toContain("reword ONE line");
    expect(POLISH_SYSTEM).not.toContain("resume strategist");
    expect(POLISH_SYSTEM).not.toContain("own notes into resume data");
  });
  it("sends lines, facts, notes and answers as JSON, and the job only when given", () => {
    const base = {
      targets,
      profile,
      notes: NOTES,
      answers: [{ question: "What did you do?", answer: "made coffee" }],
      job: null,
      jobText: "",
      skippedKeywords: ["Kubernetes"],
      summary: true,
    };
    const p = polishPrompt(base);
    expect(p.system).toBe(POLISH_SYSTEM);
    const u = JSON.parse(p.user) as Record<string, unknown>;
    expect(u.lines).toHaveLength(targets.length);
    expect(u.want_summary).toBe(true);
    expect(u.skipped_keywords).toEqual(["Kubernetes"]);
    expect(u.job).toBeUndefined();
    expect((u.facts as { roles: string[] }).roles[0]).toBe(
      "Barista at Blue Bottle Coffee, summer 2023",
    );
    const withJob = JSON.parse(
      polishPrompt({ ...base, job, jobText: "We need React" }).user,
    ) as Record<string, unknown>;
    expect(withJob.job).toEqual(job);
    expect(withJob.job_description).toBe("We need React");
  });
});

describe("collectPolishTargets", () => {
  it("lists the summary and every bullet with where it sits", () => {
    expect(targets.map((t) => t.id)).toEqual([
      "summary",
      "experience.0.bullets.0",
      "experience.0.bullets.1",
      "experience.1.bullets.0",
      "projects.0.bullets.0",
    ]);
    expect(target("experience.0.bullets.0").under).toBe("Barista at Blue Bottle Coffee");
    expect(target("projects.0.bullets.0").under).toBe("Weather Dash");
  });
  it("skips the summary when unwanted and removed entries", () => {
    const t = collectPolishTargets(profile, { summary: false, removed: ["experience.0"] });
    expect(t.map((x) => x.id)).toEqual(["experience.1.bullets.0", "projects.0.bullets.0"]);
  });
});

describe("checkPolishedLine", () => {
  const m = material();
  const id = "experience.0.bullets.0";
  const check = (text: string, tid = id) => checkPolishedLine(target(tid), text, m);

  it("accepts a same-facts reword", () => {
    expect(check("Trained new hires on the espresso machine").ok).toBe(true);
    expect(check("Organized training for new hires on the espresso machine").ok).toBe(true);
  });
  it("rejects an added number", () => {
    expect(check("Trained 40 new hires on the espresso machine").ok).toBe(false);
  });
  it("rejects an added tool", () => {
    expect(check("Trained new hires on the espresso machine using Excel").ok).toBe(false);
  });
  it("rejects led/improved without support", () => {
    expect(check("Led training of new hires on the espresso machine").ok).toBe(false);
    expect(check("Improved new hire training on the espresso machine").ok).toBe(false);
  });
  it("rejects first person", () => {
    expect(check("I trained new hires on the espresso machine").ok).toBe(false);
  });
  it("rejects dropping a number or name of the original", () => {
    const t = target("experience.1.bullets.0");
    expect(checkPolishedLine(t, "Built a booking site for a salon using React", m).ok).toBe(false);
    expect(
      checkPolishedLine(t, "Built a booking site for a salon using React and Node.js", m).ok,
    ).toBe(true);
  });
  it("rejects a name borrowed from another entry", () => {
    const res = check("Trained new hires on the espresso machine with Python and Flask");
    expect(res.ok).toBe(false);
    const own = checkPolishedLine(
      target("projects.0.bullets.0"),
      "Shows forecasts for my city using Python and Flask",
      m,
    );
    expect(own.ok).toBe(false); // first person "my" in a reword is still refused
    expect(
      checkPolishedLine(
        target("projects.0.bullets.0"),
        "Showed forecasts for a city using Python and Flask",
        m,
      ).ok,
    ).toBe(true);
  });
  it("lets a user answer to a vague question supply facts for that entry only", () => {
    const q: NoteQuestion[] = [
      {
        id: "note-1",
        kind: "vague",
        path: "experience.0.bullets.1",
        q: "",
        placeholder: "",
        optional: true,
      },
    ];
    const mm = material({
      questions: q,
      answers: { "note-1": "counts were done weekly in Excel" },
    });
    const t = target("experience.0.bullets.1");
    expect(checkPolishedLine(t, "Helped with weekly inventory counts in Excel", mm).ok).toBe(true);
    expect(
      checkPolishedLine(
        target("experience.1.bullets.0"),
        "Built a booking site for a salon using React and Node.js with Excel",
        mm,
      ).ok,
    ).toBe(false);
  });
  it("checks the summary against all material", () => {
    const s = target("summary");
    expect(checkPolishedLine(s, "Student who builds web apps with React.", m).ok).toBe(true);
    expect(checkPolishedLine(s, "Student who builds web apps with 5 years of Go.", m).ok).toBe(
      false,
    );
  });
});

describe("buildPolishMaterial", () => {
  it("ignores answers to keyword questions whose keywords were all skipped", () => {
    const kq = [{ id: "kw-1", q: "?", why: "", keywords: ["Kubernetes"] }];
    const used = material({
      keywordQuestions: kq,
      answers: { "kw-1": "I ran Kubernetes clusters" },
    });
    expect(used.global.text).toContain("Kubernetes clusters");
    const skipped = material({
      keywordQuestions: kq,
      answers: { "kw-1": "I ran Kubernetes clusters" },
      skippedKeywords: ["kubernetes"],
    });
    expect(skipped.global.text).not.toContain("Kubernetes clusters");
  });
  it("keeps per-entry grounds separate", () => {
    const m = material();
    expect(m.entries.get("experience.0")?.words.has("espresso")).toBe(true);
    expect(m.entries.get("experience.0")?.words.has("flask")).toBe(false);
    expect(m.entries.get("projects.0")?.words.has("flask")).toBe(true);
    expect(m.entries.has("education.0")).toBe(true);
  });
  it("adds no_bullets answers to their entry", () => {
    const q: NoteQuestion[] = [
      {
        id: "note-1",
        kind: "no_bullets",
        path: "experience.1",
        q: "",
        placeholder: "",
        optional: false,
      },
    ];
    const m = material({ questions: q, answers: { "note-1": "designed pages in Figma" } });
    expect(m.entries.get("experience.1")?.words.has("figma")).toBe(true);
    expect(m.entries.get("experience.0")?.words.has("figma")).toBe(false);
  });
});

describe("vetSkills", () => {
  const m = material();
  it("drops unsupported items and skipped keywords, dedupes, drops empty groups", () => {
    const out = vetSkills(
      [
        { category: "Tech", items: ["Python", "python", "Kubernetes", "SQL", " "] },
        { category: "Cloud", items: ["AWS", "Terraform"] },
        { category: "Web", items: ["React"] },
      ],
      m,
      ["React"],
    );
    expect(out.skills).toEqual([{ category: "Tech", items: ["Python", "SQL"] }]);
    expect(out.dropped).toBe(4);
  });
  it("drops a skipped keyword by alias", () => {
    const mm = material({ notes: `${NOTES}\nJS` });
    const out = vetSkills([{ category: "", items: ["JavaScript", "SQL"] }], mm, ["js"]);
    expect(out.skills[0]?.items).toEqual(["SQL"]);
  });
  it("blanks an oversized category", () => {
    const out = vetSkills([{ category: "x".repeat(60), items: ["SQL"] }], m, []);
    expect(out.skills[0]?.category).toBe("");
  });
});

describe("vetCoverLetter", () => {
  const m = material();
  const letter = (paragraphs: string[], extra = {}) =>
    PolishResponseSchema.parse({ cover_letter: { paragraphs, ...extra } }).cover_letter;

  it("returns an empty letter for null", () => {
    const v = vetCoverLetter(null, m, job, "");
    expect(v.letter.paragraphs).toEqual([]);
    expect(v.dropped).toBe(0);
  });
  it("keeps grounded paragraphs and drops one with an invented metric or claim", () => {
    const v = vetCoverLetter(
      letter([
        "I am excited to apply for the Frontend Engineer role at Acme.",
        "I built a booking site for a salon using React and Node.js.",
        "I increased salon bookings by 300% using React.",
        "I am an expert in Kubernetes.",
        "I trained new hires at Blue Bottle Coffee.",
      ]),
      m,
      job,
      "Frontend Engineer at Acme",
    );
    expect(v.letter.paragraphs).toEqual([
      "I am excited to apply for the Frontend Engineer role at Acme.",
      "I built a booking site for a salon using React and Node.js.",
      "I trained new hires at Blue Bottle Coffee.",
    ]);
    expect(v.dropped).toBe(2);
  });
  it("drops an invented employer", () => {
    const v = vetCoverLetter(letter(["At Google I built a site with React."]), m, job, "");
    expect(v.letter.paragraphs).toEqual([]);
    expect(v.dropped).toBe(1);
  });
  it("keeps recipient details only when the posting has them, and the company only when it is the job's", () => {
    const l = letter(["I built a booking site using React."], {
      recipient: { name: "Pat Lee", title: "Hiring Manager", company: "Acme" },
      date: "January 1, 2020",
      closing: "Warmly, 42",
    });
    const kept = vetCoverLetter(l, m, job, "Contact Pat Lee, Hiring Manager, at Acme");
    expect(kept.letter.recipient).toEqual({
      name: "Pat Lee",
      title: "Hiring Manager",
      company: "Acme",
    });
    expect(kept.letter.date).toBe("");
    expect(kept.letter.closing).toBe("Sincerely,");
    const dropped = vetCoverLetter(
      {
        ...(l ?? { paragraphs: [] }),
        recipient: { name: "Pat Lee", title: "CEO", company: "Globex" },
      } as NonNullable<typeof l>,
      m,
      job,
      "Frontend Engineer",
    );
    expect(dropped.letter.recipient).toEqual({ name: "", title: "", company: "" });
    expect(dropped.letter.salutation).toBe("Dear Hiring Manager,");
  });
});

describe("finishPolish", () => {
  const m = material();
  const run = (response: unknown, over: Partial<Parameters<typeof finishPolish>[0]> = {}) =>
    finishPolish({
      profile,
      targets,
      response: response === null ? null : PolishResponseSchema.parse(response),
      material: m,
      job: null,
      jobText: "",
      removed: [],
      skippedKeywords: [],
      ...over,
    });

  it("applies accepted edits and keeps the reviewed wording for rejected ones", () => {
    const out = run({
      edits: [
        { id: "experience.0.bullets.0", text: "Trained new hires on the espresso machine." },
        { id: "experience.0.bullets.1", text: "Cut inventory errors by 40%" },
        { id: "nope.0", text: "ignored" },
        { id: "experience.9.bullets.0", text: "ignored" },
      ],
    });
    expect(out.resume.experience[0]?.bullets).toEqual([
      "Trained new hires on the espresso machine.",
      "Helped with inventory counts",
    ]);
    expect(out.drafted).toBe(1);
    expect(out.kept).toBe(1);
    expect(out.rejected).toEqual([
      { id: "experience.0.bullets.1", reason: expect.stringContaining("40%") },
    ]);
    expect(out.resume.experience[1]?.bullets[0]).toBe(
      "Built a booking site for a salon using React and Node.js",
    );
  });

  it("never changes facts", () => {
    const out = run({
      edits: [{ id: "experience.0.bullets.0", text: "Trained new hires on the espresso machine" }],
      summary: "Student who builds web apps.",
      skills: [{ category: "Tech", items: ["Python", "Go"] }],
    });
    expect(out.resume.basics).toEqual(profile.basics);
    expect(out.resume.education).toEqual(profile.education);
    out.resume.experience.forEach((e, i) => {
      const p = profile.experience[i];
      expect([e.role, e.company, e.location, e.dates]).toEqual([
        p?.role,
        p?.company,
        p?.location,
        p?.dates,
      ]);
    });
    expect(out.resume.projects[0]).toMatchObject({ name: "Weather Dash", tech: "Python, Flask" });
  });

  it("keeps everything reviewed when every line is rejected", () => {
    const out = run({
      edits: [
        { id: "experience.0.bullets.0", text: "Led 40 baristas" },
        { id: "experience.0.bullets.1", text: "Increased sales 20%" },
        { id: "experience.1.bullets.0", text: "Built a site in Rust" },
        { id: "projects.0.bullets.0", text: "Deployed on Kubernetes" },
      ],
      summary: "Seasoned expert with 10 years.",
      skills: [{ category: "", items: ["Kubernetes"] }],
    });
    expect(out.drafted).toBe(0);
    expect(out.kept).toBe(4);
    expect(out.summary).toBe("kept");
    expect(out.resume.summary).toBe("Student who builds web apps.");
    expect(out.resume.skills).toEqual(profile.skills);
    expect(out.skillsDropped).toBe(1);
    expect(out.resume.experience[0]?.bullets).toEqual([
      "Trained new hires on the espresso machine",
      "Helped with inventory counts",
    ]);
  });

  it("returns the tidied reviewed profile when no call was made or the reply is empty", () => {
    for (const response of [null, {}]) {
      const out = run(response);
      expect(out.drafted).toBe(0);
      expect(out.kept).toBe(0);
      expect(out.summary).toBe("kept");
      expect(out.letter).toBe("none");
      expect(out.coverLetter).toBeNull();
      expect(out.resume.experience[0]?.bullets[0]).toBe(
        "Trained new hires on the espresso machine",
      );
      expect(out.resume.skills).toEqual(profile.skills);
    }
  });

  it("treats a duplicated id as untrustworthy", () => {
    const out = run({
      edits: [
        { id: "experience.0.bullets.0", text: "Trained new hires on the espresso machine." },
        { id: "experience.0.bullets.0", text: "Trained new hires on the espresso machine!" },
      ],
    });
    expect(out.drafted).toBe(0);
    expect(out.kept).toBe(1);
    expect(out.rejected[0]?.id).toBe("experience.0.bullets.0");
  });

  it("removes dropped entries and entries left empty", () => {
    const out = run(
      {
        edits: [
          { id: "experience.0.bullets.0", text: "Trained new hires on the espresso machine" },
        ],
      },
      { removed: ["experience.0", "education.0"] },
    );
    expect(out.resume.experience.map((e) => e.role)).toEqual(["Freelance web dev"]);
    expect(out.resume.education).toEqual([]);
    expect(out.drafted).toBe(0);
  });

  it("accepts a grounded summary, and writes one only when none was reviewed", () => {
    const polished = run({ summary: "Student who builds web apps with React." });
    expect(polished.summary).toBe("polished");
    expect(polished.resume.summary).toBe("Student who builds web apps with React.");

    const noSummary: Resume = { ...profile, summary: "" };
    const t = collectPolishTargets(noSummary, { summary: true, removed: [] });
    const m2 = material({ profile: noSummary });
    const wrote = finishPolish({
      profile: noSummary,
      targets: t,
      response: PolishResponseSchema.parse({ summary: "Student who builds web apps with React." }),
      material: m2,
      job: null,
      jobText: "",
      removed: [],
      skippedKeywords: [],
    });
    expect(wrote.summary).toBe("polished");
    const invented = finishPolish({
      profile: noSummary,
      targets: t,
      response: PolishResponseSchema.parse({ summary: "Expert engineer with 8 years at Google." }),
      material: m2,
      job: null,
      jobText: "",
      removed: [],
      skippedKeywords: [],
    });
    expect(invented.summary).toBe("none");
    expect(invented.resume.summary).toBe("");
  });

  it("does not add a summary the user hid", () => {
    const t = collectPolishTargets(profile, { summary: false, removed: [] });
    const out = run({ summary: "Student who builds web apps with React." }, { targets: t });
    expect(out.resume.summary).toBe("Student who builds web apps.");
    expect(out.summary).toBe("kept");
  });

  it("vets skills, never loses the user's own and respects skipped keywords", () => {
    const out = run(
      { skills: [{ category: "Languages", items: ["Python", "SQL", "Kubernetes"] }] },
      { skippedKeywords: ["Kubernetes"] },
    );
    expect(out.resume.skills).toEqual([
      { category: "Languages", items: ["Python", "SQL"] },
      { category: "Other", items: ["React", "Git"] },
    ]);
    expect(out.skillsDropped).toBe(1);
  });

  it("drafts a cover letter only with a job and reports how much survived", () => {
    const paragraphs = [
      "I built a booking site for a salon using React and Node.js.",
      "I grew bookings by 300%.",
    ];
    const partial = run({ cover_letter: { paragraphs } }, { job, jobText: "Frontend Engineer" });
    expect(partial.letter).toBe("partial");
    expect(partial.coverLetter?.paragraphs).toHaveLength(1);
    const full = run({ cover_letter: { paragraphs: [paragraphs[0]] } }, { job, jobText: "x" });
    expect(full.letter).toBe("drafted");
    const empty = run({}, { job, jobText: "x" });
    expect(empty.letter).toBe("empty");
    expect(empty.coverLetter?.paragraphs).toEqual([]);
    const none = run({ cover_letter: { paragraphs } });
    expect(none.letter).toBe("none");
    expect(none.coverLetter).toBeNull();
  });
});
