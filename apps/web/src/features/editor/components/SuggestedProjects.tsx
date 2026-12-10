import type { SuggestedProject } from "@resume-forge/core";
import { Check, Hammer } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Tooltip } from "@/components/ui/tooltip.tsx";

export function SuggestedProjects({
  projects,
  added,
  onAdd,
}: {
  projects: readonly SuggestedProject[];
  added: readonly string[];
  onAdd: (p: SuggestedProject) => void;
}) {
  if (projects.length === 0) return null;
  return (
    <Card className="space-y-4" role="region" aria-labelledby="sp-title">
      <div>
        <CardTitle id="sp-title">Project ideas to close your gaps</CardTitle>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          These are plans, not achievements. Build one for real first, then add it. It will be
          labelled as a personal project.
        </p>
      </div>
      <ul className="space-y-4">
        {projects.map((p) => {
          const done = added.includes(p.name);
          return (
            <li
              key={p.name}
              className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
            >
              <p className="text-sm font-semibold">
                {p.name}
                {p.skill && (
                  <span className="ml-2 font-normal text-slate-600 dark:text-slate-400">
                    for {p.skill}
                  </span>
                )}
              </p>
              {p.tech && <p className="text-xs text-slate-500 dark:text-slate-400">{p.tech}</p>}
              <p className="text-sm text-slate-700 dark:text-slate-300">{p.plan}</p>
              {done ? (
                <p className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="size-4" aria-hidden="true" /> Added to your resume
                </p>
              ) : (
                <Tooltip content="Only add this after you have really built it.">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onAdd(p);
                    }}
                    aria-label={`I built this: add ${p.name} to resume`}
                  >
                    <Hammer className="size-4" aria-hidden="true" />I built this: add to resume
                  </Button>
                </Tooltip>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
