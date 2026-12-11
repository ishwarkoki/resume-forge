import { PROVIDERS, type ProviderId } from "@resume-forge/core";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/components/ui/badge.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";

interface GuideEntry {
  id: ProviderId;
  steps: string[];
  note: string;
  recommended?: boolean;
}

const FREE: GuideEntry[] = [
  {
    id: "groq",
    recommended: true,
    steps: [
      "Go to console.groq.com and sign up for a free account (no card needed).",
      "Open API Keys and choose Create API Key. Give it any name.",
      "Copy the key straight away. It is shown only once.",
      "In Resume Forge pick Groq, paste the key and leave Model empty. It then uses openai/gpt-oss-120b.",
    ],
    note: "Fast and the most reliable free option here. The free plan has per-minute and per-day limits (for gpt-oss-120b roughly 30 requests and 8K tokens per minute); Resume Forge waits and retries briefly, and if you still see a rate limit message, wait a minute. If a request is reported as too large, shorten the resume or job text, or try openai/gpt-oss-20b.",
  },
  {
    id: "gemini",
    steps: [
      "Sign in to Google AI Studio with a Google account.",
      "Choose Get API key, then Create API key.",
      "Copy the key and paste it into Resume Forge. Leave Model empty to use gemini-3.5-flash-lite.",
    ],
    note: "The free tier works but has tight per-minute and per-day request limits, so rate limit (429) errors are common; try Groq first. Older model ids such as gemini-2.5-flash and gemini-2.0-flash are retired and give a 404, so do not type them. Free-tier prompts may be used by Google to improve products, so avoid pasting anything you consider confidential.",
  },
  {
    id: "openrouter",
    steps: [
      "Create an OpenRouter account.",
      "Open Keys and create a key.",
      "Paste it into Resume Forge. Leave Model empty to use openrouter/free, or type a model id ending in :free.",
    ],
    note: "One key for many models. Free models allow 20 requests per minute and 50 per day (1000 per day once you have bought 10 credits). The free router picks whichever free model is available, so quality and speed vary.",
  },
];

const PAID: GuideEntry[] = [
  {
    id: "anthropic",
    steps: [
      "Create an Anthropic Console account and add a small prepaid credit.",
      "Open Settings, then API keys, and create a key.",
      "Paste it into Resume Forge.",
    ],
    note: "Best writing quality in our experience. A tailored resume and letter typically costs a few cents.",
  },
  {
    id: "openai",
    steps: [
      "Create an OpenAI Platform account and add billing credit.",
      "Open API keys and create a new secret key.",
      "Paste it into Resume Forge.",
    ],
    note: "Reliable structured output. Costs are a few cents per run with the default model.",
  },
];

function ProviderCard({ entry }: { entry: GuideEntry }) {
  const p = PROVIDERS[entry.id];
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>{p.label}</CardTitle>
        <Badge tone={p.free ? "success" : "neutral"}>{p.free ? "Free tier" : "Paid"}</Badge>
        {entry.recommended ? <Badge tone="accent">Recommended</Badge> : null}
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
        {entry.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="text-sm text-slate-600 dark:text-slate-400">{entry.note}</p>
      <a
        href={p.keyUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-sm font-medium text-accent-700 underline dark:text-accent-400"
      >
        Open the {p.label} key page <ExternalLink className="size-3" aria-hidden="true" />
      </a>
    </Card>
  );
}

const BUILD_STEPS = [
  ["Notes", "Paste your notes."],
  ["Sections", "Pick which sections to include. Add a job posting here if you have one."],
  ["AI key", "Paste a key, or choose Write it myself."],
  ["Review", "Check what we understood and fix or confirm anything flagged."],
  ["Editor", "Polish the resume and download it."],
] as const;

const LINK_CLASS = "font-medium text-accent-700 underline underline-offset-2 dark:text-accent-400";

function BuildFromNotes() {
  return (
    <section className="space-y-4" aria-labelledby="build-title" id="build-from-notes">
      <h2 id="build-title" className="text-xl font-semibold">
        No resume yet? Build one from your notes
      </h2>
      <Card className="space-y-4">
        <p className="text-sm text-slate-700 dark:text-slate-300">
          Paste any messy notes: jobs, dates, projects, school, skills and links, in any order. We
          turn them into a resume you can edit.
        </p>
        <ol className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
          {BUILD_STEPS.map(([name, what], i) => (
            <li key={name}>
              <span className="font-medium text-slate-900 dark:text-slate-50">
                {i + 1}. {name}.
              </span>{" "}
              {what}
            </li>
          ))}
        </ol>
        <div className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
          <p>
            <span className="font-medium text-slate-900 dark:text-slate-50">
              What the AI may do:
            </span>{" "}
            reword and organise what is in your notes.
          </p>
          <p>
            <span className="font-medium text-slate-900 dark:text-slate-50">
              What it may not do:
            </span>{" "}
            invent anything. An employer, date, degree or number it cannot find in your notes is
            left blank and flagged, so you can fix it or confirm it is true.
          </p>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-300">
          <span className="font-medium text-slate-900 dark:text-slate-50">
            Why do I need an AI key for this?
          </span>{" "}
          The AI reads and rewords your notes, and your browser talks to the provider directly. See{" "}
          <a href="#free-title" className={LINK_CLASS}>
            how to get a key
          </a>
          . No key? Choose Write it myself: you get a blank resume with the email, phone and links
          from your notes, with your notes beside the editor.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Aiming at a job? Add the posting on the Sections step to get keyword questions you answer
          only if true, an ATS keyword panel and a cover letter. Skipped it? You can still use
          Tailor this resume to a job from the editor.
        </p>
        <Link
          to="/build"
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-accent-700 underline underline-offset-4 dark:text-accent-400"
        >
          Build a resume from my notes
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Card>
    </section>
  );
}

export function GuidePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 animate-rise">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm font-medium text-accent-700 dark:text-accent-400"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to Resume Forge
      </Link>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Getting an AI key</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Resume Forge has no server. Your browser talks directly to the AI provider you choose,
          using a key that you own. That keeps your resume private, and the cost is yours to
          control.
        </p>
      </div>

      <section className="space-y-4" aria-labelledby="free-title">
        <h2 id="free-title" className="text-xl font-semibold">
          Free options
        </h2>
        {FREE.map((e) => (
          <ProviderCard key={e.id} entry={e} />
        ))}
      </section>

      <section className="space-y-4" aria-labelledby="paid-title">
        <h2 id="paid-title" className="text-xl font-semibold">
          Paid options
        </h2>
        {PAID.map((e) => (
          <ProviderCard key={e.id} entry={e} />
        ))}
      </section>

      <BuildFromNotes />

      <Card className="space-y-2">
        <CardTitle>Keeping your key safe</CardTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
          <li>
            By default the key lives only in this tab&apos;s session storage and vanishes when you
            close it.
          </li>
          <li>Use Remember on this device only on a computer you own.</li>
          <li>Set a low spending limit on paid keys, and delete the key when you are done.</li>
          <li>
            Never share a key in screenshots or messages. Use Clear all data in the header to wipe
            everything.
          </li>
        </ul>
      </Card>
    </div>
  );
}
