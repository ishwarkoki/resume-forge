import { GenerationSchema, JobSchema, ResumeSchema, type Generation } from "@resume-forge/core";

export const sampleResume = ResumeSchema.parse({
  basics: {
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "555-0100",
    location: "London",
    links: [],
  },
  summary: "Engineer who builds reliable data pipelines.",
  skills: [{ category: "Languages", items: ["Python", "SQL"] }],
  experience: [
    {
      role: "Data Engineer",
      company: "Analytical Engines Ltd",
      location: "London",
      dates: "2020 - 2024",
      bullets: ["Built ETL pipelines in Python processing 2M rows daily."],
    },
  ],
  education: [
    {
      school: "University of London",
      degree: "BSc Mathematics",
      location: "",
      dates: "2016",
      details: "",
    },
  ],
});

export const sampleJob = JobSchema.parse({
  company: "Acme",
  title: "Senior Data Engineer",
  must_have: ["Python", "Spark"],
  nice_to_have: ["Airflow"],
});

export const sampleGeneration: Generation = GenerationSchema.parse({
  resume: sampleResume,
  cover_letter: {
    date: "June 1, 2026",
    recipient: { name: "Pat", title: "Hiring Manager", company: "Acme" },
    salutation: "Dear Pat,",
    paragraphs: ["I would love to join Acme."],
    closing: "Sincerely,",
  },
  suggested_projects: [
    {
      skill: "Spark",
      name: "Spark Taxi Pipeline",
      tech: "Spark, Parquet",
      plan: "Process the NYC taxi dataset.",
      bullets: ["Processed 10M trips with PySpark."],
    },
  ],
});
