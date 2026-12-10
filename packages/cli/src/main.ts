/**
 * resume-forge CLI: render application.json (resume + cover_letter) to .tex and PDF.
 * Usage: node --experimental-strip-types src/main.ts <application.json> [--no-pdf]
 * PDF needs a LaTeX engine: tectonic (preferred), latexmk, xelatex or pdflatex.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { argv, exit } from "node:process";
import { z } from "zod";
import {
  CoverLetterSchema,
  ResumeSchema,
  coverLetterToTex,
  resumeToTex,
  scoreResume,
  JobSchema,
} from "@resume-forge/core";

const ApplicationSchema = z.object({
  job: JobSchema.optional(),
  resume: ResumeSchema,
  cover_letter: CoverLetterSchema.optional(),
});

function findEngine(): string[] | undefined {
  const candidates: [string, string[]][] = [
    ["tectonic", []],
    ["latexmk", ["-pdf", "-interaction=nonstopmode"]],
    ["xelatex", ["-interaction=nonstopmode"]],
    ["pdflatex", ["-interaction=nonstopmode"]],
  ];
  for (const [cmd, args] of candidates) {
    const probe = spawnSync(cmd, ["--version"], { stdio: "ignore" });
    if (probe.status === 0) return [cmd, ...args];
  }
  return undefined;
}

function main(): void {
  const input = argv[2];
  if (!input) {
    console.error("Usage: resume-forge <application.json> [--no-pdf]");
    exit(2);
  }
  const path = resolve(input);
  const parsed = ApplicationSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!parsed.success) {
    console.error(z.prettifyError(parsed.error));
    exit(1);
  }
  const { resume, cover_letter: cover, job } = parsed.data;
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });

  const outputs = [["resume.tex", resumeToTex(resume)]] as [string, string][];
  if (cover) outputs.push(["cover_letter.tex", coverLetterToTex(resume, cover)]);
  for (const [name, text] of outputs) writeFileSync(resolve(dir, name), text);

  if (!argv.includes("--no-pdf")) {
    const engine = findEngine();
    if (!engine) {
      console.error("No LaTeX engine found. Install tectonic, or pass --no-pdf.");
      exit(1);
    }
    const [cmd = "", ...args] = engine;
    for (const [name] of outputs) {
      const r = spawnSync(cmd, [...args, name], { cwd: dir, encoding: "utf8" });
      if (r.status !== 0) {
        console.error(`LaTeX failed for ${name}:\n${r.stdout}\n${r.stderr}`);
        exit(1);
      }
      console.log(`built ${name.replace(".tex", ".pdf")}`);
    }
  }

  if (job) {
    const report = scoreResume(resume, job);
    console.log(`ATS keyword coverage: ${report.score}%`);
    if (report.missing.length)
      console.log(`Missing (add only if true): ${report.missing.join(", ")}`);
  }
}

main();
