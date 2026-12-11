import { BuildExtractionSchema, JobSchema, type BuildExtraction } from "@resume-forge/core";

/** A reviewed extraction as the Review step receives it: one blanked company, one dropped line. */
export function sampleExtraction(withJob = false): BuildExtraction {
  return BuildExtractionSchema.parse({
    profile: {
      basics: { name: "Ana Rivera", email: "ana.r@example.com", phone: "", location: "Austin TX" },
      summary: "",
      skills: [{ category: "", items: ["Python", "SQL"] }],
      experience: [
        {
          role: "Barista",
          company: "",
          location: "",
          dates: "summer 2024",
          bullets: ["Trained 2 new hires"],
        },
      ],
      projects: [
        {
          name: "Discord bot",
          tech: "Python",
          dates: "",
          link: "",
          bullets: ["Built a bot for a club of about 300 members"],
        },
      ],
      education: [
        {
          school: "UT Austin",
          degree: "",
          location: "",
          dates: "May 2027",
          details: "",
        },
      ],
    },
    job: withJob
      ? JobSchema.parse({ company: "Acme", title: "Engineer", must_have: ["Docker"] })
      : null,
    flags: [
      {
        id: "flag-1",
        kind: "unsupported_value",
        path: "experience.0.company",
        value: "Self-employed",
        message: `We couldn't find "Self-employed" in your notes, so we left it blank.`,
      },
      {
        id: "flag-2",
        kind: "dropped_line",
        path: "projects.0",
        value: "Reduced latency by 40%",
        message: "We removed a line your notes don't support.",
      },
    ],
    questions: [
      {
        id: "note-1",
        kind: "missing",
        path: "experience.0.company",
        q: "Where did you work as Barista?",
        placeholder: "Add company",
        optional: false,
      },
    ],
    keywordQuestions: withJob
      ? [
          {
            id: "kw-1",
            q: "Have you used Docker?",
            why: "",
            keywords: ["Docker"],
          },
        ]
      : [],
  });
}
