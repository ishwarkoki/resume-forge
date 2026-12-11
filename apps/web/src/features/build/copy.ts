/** Static copy for the build steps (kept out of the components so it is easy to review). */

export const NOTES_OUTLINE = `Jobs and internships (role, where, when, what you did)
-

Projects (name, what it does, tools)
-

Education (school, degree, when)
-

Skills
-

Contact (email, phone, links)
-
`;

export const NOTES_EXAMPLE = `cs junior at UT Austin, grad may 2027, gpa 3.6
built a discord bot for our club in python (discord.py), ~300 members use it
barista at Blue Bottle summer 2024, trained 2 new hires
did some freelance website stuff
skills: python, sql, git, figma
ana.r@example.com, austin tx, github.com/anar`;

export const NOTES_PRIVACY =
  "Your notes never leave your browser except to the AI provider you choose.";

export const PRESET_DESCRIPTIONS = {
  student: "Education and projects first. No summary.",
  career_change: "Summary and skills lead, then projects.",
  experienced: "Summary and experience lead. Projects hidden.",
} as const;

export const SECTIONS_HINT =
  "Volunteering and leadership go under Experience. Awards go under Certifications.";

export const REPLACE_WARNING =
  "This replaces the resume in your editor. Download it first to keep it.";
