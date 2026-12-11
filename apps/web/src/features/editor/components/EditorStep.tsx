import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { ExportBar } from "@/features/export/components/ExportBar.tsx";
import { PdfPreview } from "@/features/pdf/PdfPreview.tsx";
import { ColorPicker } from "@/features/pdf/ColorPicker.tsx";
import { FitToggle } from "@/features/pdf/FitToggle.tsx";
import { TemplatePicker } from "@/features/pdf/TemplatePicker.tsx";
import type { PdfPick, PreviewTarget } from "@/features/pdf/pick.ts";
import { RewritePopover } from "@/features/rewrite/RewritePopover.tsx";
import { TightenPanel } from "@/features/tighten/TightenPanel.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { sectionFieldId, useFocusRequest } from "@/stores/focus.ts";
import { useWizard, type DocTab } from "@/stores/wizard.ts";
import { NotesPanel } from "./NotesPanel.tsx";
import { TailorBridge } from "./TailorBridge.tsx";
import { AtsPanel } from "./AtsPanel.tsx";
import { CoverLetterForm } from "./CoverLetterForm.tsx";
import { ResumeForm } from "./ResumeForm.tsx";
import { SuggestedProjects } from "./SuggestedProjects.tsx";

export function EditorStep() {
  const resume = useWizard((s) => s.resume);
  const letter = useWizard((s) => s.coverLetter);
  const job = useWizard((s) => s.job);
  const origin = useWizard((s) => s.origin);
  const rev = useWizard((s) => s.resumeRev);
  const suggested = useWizard((s) => s.suggestedProjects);
  const added = useWizard((s) => s.addedProjects);
  const addProject = useWizard((s) => s.addSuggestedProject);
  const layout = useWizard((s) => s.layout);
  const setLayout = useWizard((s) => s.setLayout);
  const [tabState, setTab] = useState<DocTab>("resume");
  const [pick, setPick] = useState<{ pick: PdfPick; seq: number } | null>(null);
  const request = useFocusRequest((s) => s.request);
  const [seenRequest, setSeenRequest] = useState(0);

  // A jump request may come from another tab; show the tab its field lives on.
  if (request && request.nonce !== seenRequest) {
    setSeenRequest(request.nonce);
    setTab(request.tab);
  }

  // The last jump made by a plain click, so the double-click that follows it does not repeat it.
  const lastJump = useRef({ key: "", at: 0 });
  const jump = useCallback((fieldId: string, line?: number) => {
    lastJump.current = { key: `${fieldId}#${line ?? ""}`, at: Date.now() };
    useFocusRequest.getState().requestFocus(fieldId, line);
  }, []);
  const onPick = useCallback(
    (p: PdfPick | null) => {
      if (!p) {
        setPick(null);
        toast("Could not tell which line that is. Try double-clicking a longer phrase.");
        return;
      }
      const { fieldId, line } = p.candidate;
      const repeat =
        lastJump.current.key === `${fieldId}#${line ?? ""}` &&
        Date.now() - lastJump.current.at < 800;
      if (!repeat) jump(fieldId, line);
      // Facts (dates, employers, schools) only navigate; wording can be rewritten for the rest.
      setPick((prev) =>
        p.candidate.kind === "fact" ? null : { pick: p, seq: (prev?.seq ?? 0) + 1 },
      );
    },
    [jump],
  );
  const onNavigate = useCallback(
    (t: PreviewTarget | null) => {
      setPick(null);
      if (!t) {
        toast("That text is not part of any section.");
      } else if (t.kind === "field") {
        jump(t.candidate.fieldId, t.candidate.line);
      } else if (t.kind === "section") {
        jump(sectionFieldId(t.section));
      } else {
        jump(t.fieldId ?? sectionFieldId("contact"));
      }
    },
    [jump],
  );
  const closePick = useCallback(() => {
    setPick(null);
  }, []);

  if (!resume || !letter) return null;
  // Without a job there is no cover letter, whatever tab was remembered.
  const tab = job ? tabState : "resume";
  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        setTab(v === "cover" ? "cover" : "resume");
        setPick(null);
      }}
      className="animate-rise space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList aria-label="Document">
          <TabsTrigger value="resume">Resume</TabsTrigger>
          {job && <TabsTrigger value="cover">Cover letter</TabsTrigger>}
        </TabsList>
        <ExportBar kind={tab} resume={resume} letter={letter} layout={layout} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-4 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto lg:pr-2">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-600 dark:text-slate-400">Style</p>
            <TemplatePicker
              value={layout.template}
              onChange={(template) => {
                setLayout({ template });
              }}
            />
            <p className="mb-2 mt-4 text-sm font-medium text-slate-600 dark:text-slate-400">
              Colour
            </p>
            <ColorPicker
              value={layout.accent}
              onChange={(accent) => {
                setLayout({ accent });
              }}
            />
            {tab === "resume" && (
              <FitToggle
                checked={layout.fit === true}
                onChange={(fit) => {
                  setLayout({ fit });
                }}
              />
            )}
          </div>
          <TabsContent value="resume" className="space-y-4">
            {job ? <AtsPanel resume={resume} job={job} /> : <TailorBridge resume={resume} />}
            <SuggestedProjects projects={suggested} added={added} onAdd={addProject} />
            <TightenPanel />
            {origin === "build" && <NotesPanel />}
            <ResumeForm key={rev} />
          </TabsContent>
          {job && (
            <TabsContent value="cover">
              <CoverLetterForm />
            </TabsContent>
          )}
        </div>

        <div className="min-w-0 lg:sticky lg:top-24">
          <p className="mb-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            Preview <span className="font-normal">(the PDF you will download)</span>
          </p>
          {/* A scrollable region must be keyboard-focusable (axe: scrollable-region-focusable). */}
          <div
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            role="region"
            aria-label="Resume preview"
            className="rounded-xl border border-slate-200 bg-slate-200/60 p-2 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto"
          >
            <PdfPreview
              kind={tab}
              resume={resume}
              letter={letter}
              layout={layout}
              onPick={onPick}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      </div>
      {pick && <RewritePopover key={pick.seq} pick={pick.pick} onClose={closePick} />}
    </Tabs>
  );
}
