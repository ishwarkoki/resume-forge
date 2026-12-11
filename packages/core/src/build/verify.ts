import { planKeywordQuestions } from "../keywords/questions.ts";
import { pruneBlankEntries, sectionHasContent } from "../schema/layout.ts";
import type { Resume } from "../schema/resume.ts";
import { planNoteQuestions } from "./gaps.ts";
import {
  buildGround,
  checkGroundedLine,
  supportsContact,
  supportsDates,
  supportsName,
  type Ground,
} from "./ground.ts";
import { tidyLine } from "./paths.ts";
import type { BuildExtraction, NoteFlag, NotesExtraction } from "./types.ts";

type Section = "experience" | "projects" | "education";
type Kind = "name" | "dates" | "email" | "phone" | "url";

const EXTRACT_BUDGET = 0.5;

const quote = (s: string): string => (s.length > 60 ? `${s.slice(0, 57)}...` : s);

function supported(g: Ground, kind: Kind, value: string): boolean {
  if (kind === "name") return supportsName(g, value);
  if (kind === "dates") return supportsDates(g, value);
  return supportsContact(g, kind, value);
}

const FIELDS: Readonly<Record<Section, readonly (readonly [string, Kind])[]>> = {
  experience: [
    ["role", "name"],
    ["company", "name"],
    ["location", "name"],
    ["dates", "dates"],
  ],
  projects: [
    ["name", "name"],
    ["tech", "name"],
    ["dates", "dates"],
    ["link", "url"],
  ],
  education: [
    ["school", "name"],
    ["degree", "name"],
    ["location", "name"],
    ["dates", "dates"],
    ["details", "name"],
  ],
};

const entryFilled = (section: Section, e: Resume[Section][number]): boolean => {
  const probe: Resume = {
    basics: { name: "", email: "", phone: "", location: "", links: [] },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
    [section]: [e],
  };
  return sectionHasContent(probe, section);
};

/**
 * Checks every fact the model extracted against the notes alone. A fact the notes do not support
 * is blanked (or the line removed) and flagged, so the user can restore it if it is true.
 * Entries that carry a flag stay (so the flag has somewhere to live); other empty ones go.
 */
export function verifyExtraction(
  profile: Resume,
  notes: string,
): { profile: Resume; flags: NoteFlag[] } {
  const g = buildGround([notes]);
  const flags: NoteFlag[] = [];
  const flag = (kind: NoteFlag["kind"], path: string, value: string, message: string): void => {
    flags.push({ id: `flag-${flags.length + 1}`, kind, path, value, message });
  };
  const unsupported = (path: string, value: string): void => {
    flag(
      "unsupported_value",
      path,
      value,
      `We couldn't find "${quote(value)}" in your notes, so we left it blank.`,
    );
  };
  const droppedLine = (path: string, value: string): void => {
    flag(
      "dropped_line",
      path,
      value,
      `We removed "${quote(value)}" because it says something your notes don't.`,
    );
  };

  const checkBullets = (path: string, bullets: readonly string[]): string[] => {
    const kept: string[] = [];
    for (const raw of bullets) {
      const b = raw.trim();
      if (!b) continue;
      const res = checkGroundedLine(b, {
        kind: "bullet",
        names: g,
        words: g,
        budget: EXTRACT_BUDGET,
      });
      if (res.ok) kept.push(b);
      else droppedLine(path, b);
    }
    return kept;
  };

  const basics = { ...profile.basics };
  const checkBasic = (key: "name" | "email" | "phone" | "location", kind: Kind): void => {
    const v = basics[key].trim();
    basics[key] = v;
    if (v && !supported(g, kind, v)) {
      unsupported(`basics.${key}`, v);
      basics[key] = "";
    }
  };
  checkBasic("name", "name");
  checkBasic("email", "email");
  checkBasic("phone", "phone");
  checkBasic("location", "name");
  const links = basics.links.filter((l, i) => {
    const url = l.url.trim();
    if (!url) return false;
    if (supportsContact(g, "url", url)) return true;
    unsupported(`basics.links.${i}`, url);
    return false;
  });

  let summary = profile.summary.trim();
  if (summary) {
    const res = checkGroundedLine(summary, {
      kind: "summary",
      names: g,
      words: g,
      budget: EXTRACT_BUDGET,
    });
    if (!res.ok) {
      droppedLine("summary", summary);
      summary = "";
    }
  }

  const droppedSkills: string[] = [];
  const skills = profile.skills
    .map((grp) => {
      const items: string[] = [];
      for (const raw of grp.items) {
        const item = raw.trim();
        if (!item) continue;
        if (supportsName(g, item)) items.push(item);
        else droppedSkills.push(item);
      }
      return { category: grp.category.trim(), items };
    })
    .filter((grp) => grp.items.length > 0);
  if (droppedSkills.length > 0) {
    flag(
      "dropped_skill",
      "skills",
      droppedSkills.join(", "),
      `We removed ${droppedSkills.map(quote).join(", ")} because your notes don't mention ${droppedSkills.length === 1 ? "it" : "them"}.`,
    );
  }

  const checkEntry = <T extends Resume[Section][number]>(section: Section, e: T, i: number): T => {
    const out: Record<string, unknown> = { ...e };
    for (const [key, kind] of FIELDS[section]) {
      const raw = out[key];
      const v = (typeof raw === "string" ? raw : "").trim();
      out[key] = v;
      if (v && !supported(g, kind, v)) {
        unsupported(`${section}.${i}.${key}`, v);
        out[key] = "";
      }
    }
    if (section !== "education") {
      out.bullets = checkBullets(`${section}.${i}`, (e as { bullets: string[] }).bullets);
    }
    return out as T;
  };
  const experience = profile.experience.map((e, i) => checkEntry("experience", e, i));
  const projects = profile.projects.map((p, i) => checkEntry("projects", p, i));
  const education = profile.education.map((e, i) => checkEntry("education", e, i));

  const certifications: string[] = [];
  profile.certifications.forEach((raw, i) => {
    const c = raw.trim();
    if (!c) return;
    if (supportsName(g, c)) certifications.push(c);
    else droppedLine(`certifications.${i}`, c);
  });

  // Drop entries that ended up empty and have nothing to restore, and renumber flag paths.
  const flagged = (section: Section, i: number): boolean =>
    flags.some((f) => f.path === `${section}.${i}` || f.path.startsWith(`${section}.${i}.`));
  const maps: Record<Section, Map<number, number>> = {
    experience: new Map(),
    projects: new Map(),
    education: new Map(),
  };
  const keep = <T extends Resume[Section][number]>(section: Section, list: T[]): T[] =>
    list.filter((e, i) => {
      if (!entryFilled(section, e) && !flagged(section, i)) return false;
      maps[section].set(i, maps[section].size);
      return true;
    });
  const next: Resume = {
    basics: { ...basics, links },
    summary,
    skills,
    experience: keep("experience", experience),
    projects: keep("projects", projects),
    education: keep("education", education),
    certifications,
  };
  const remapped = flags.map((f) => {
    const m = /^(experience|projects|education)\.(\d+)(.*)$/.exec(f.path);
    if (!m) return f;
    const section = m[1] as Section;
    const n = maps[section].get(Number(m[2]));
    return n === undefined ? f : { ...f, path: `${section}.${n}${m[3] ?? ""}` };
  });
  return { profile: next, flags: remapped };
}

/** True when the notes yielded no work, project, school or skill at all. */
export function extractionIsEmpty(profile: Resume): boolean {
  const pruned = pruneBlankEntries(profile);
  return (
    pruned.experience.length === 0 &&
    pruned.projects.length === 0 &&
    pruned.education.length === 0 &&
    !sectionHasContent(profile, "skills")
  );
}

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Verifies a raw model reply and plans the questions the Review step asks. */
export function finishExtraction(
  raw: NotesExtraction,
  notes: string,
  jobText: string,
): BuildExtraction {
  const { profile, flags } = verifyExtraction(raw.profile, notes);
  const haystack = norm(notes);
  const unplaced = raw.unplaced
    .map((l) => tidyLine(l))
    .filter((l) => norm(l).length > 0 && haystack.includes(norm(l)))
    .slice(0, 5);
  const hasJob = jobText.trim() !== "";
  return {
    profile,
    job: hasJob ? raw.job : null,
    flags,
    questions: planNoteQuestions(profile, { modelQuestions: raw.questions, unplaced }),
    keywordQuestions: hasJob ? planKeywordQuestions(profile, raw.job) : [],
  };
}
