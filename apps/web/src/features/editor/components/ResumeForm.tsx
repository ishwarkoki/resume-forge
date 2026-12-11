import {
  moveItem,
  normalizeOrder,
  ResumeSchema,
  SECTION_TITLES,
  type Resume,
  type SectionId,
} from "@resume-forge/core";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Input, Textarea } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { cn } from "@/lib/cn.ts";
import { fieldElementId, sectionOfField, useFocusRequest } from "@/stores/focus.ts";
import { useWizard } from "@/stores/wizard.ts";
import { CsvField, LinesField } from "./fields.tsx";
import { LIFTED, MoveButtons, SortableItem, SortableList } from "./sortable.tsx";

type TextName =
  | "basics.name"
  | "basics.email"
  | "basics.phone"
  | "basics.location"
  | `basics.links.${number}.label`
  | `basics.links.${number}.url`
  | `skills.${number}.category`
  | `experience.${number}.${"role" | "company" | "location" | "dates"}`
  | `projects.${number}.${"name" | "tech" | "dates" | "link"}`
  | `education.${number}.${"school" | "degree" | "location" | "dates" | "details"}`;

function Text({ name, label }: { name: TextName; label: string }) {
  const { register } = useFormContext<Resume>();
  const id = `f-${name.replaceAll(".", "-")}`;
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="mt-1" {...register(name)} />
    </div>
  );
}

/** A fixed (non-reorderable) card, used for Contact. */
function Section({
  id,
  title,
  children,
  onAdd,
  addLabel,
}: {
  id: string;
  title: string;
  children: ReactNode;
  onAdd?: () => void;
  addLabel?: string;
}) {
  return (
    <Card id={id} tabIndex={-1} className="space-y-4 focus:outline-none">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {onAdd && <AddButton onAdd={onAdd} label={addLabel} />}
      </div>
      {children}
    </Card>
  );
}

function AddButton({ onAdd, label }: { onAdd: () => void; label?: string | undefined }) {
  return (
    <Button size="sm" variant="secondary" onClick={onAdd}>
      <Plus className="size-4" aria-hidden="true" />
      {label ?? "Add"}
    </Button>
  );
}

/** A reorderable, hideable resume section. Hidden sections keep their content and position. */
function SortableSection({
  id,
  index,
  count,
  hidden,
  onMove,
  onToggle,
  onAdd,
  addLabel,
  children,
}: {
  id: SectionId;
  index: number;
  count: number;
  hidden: boolean;
  onMove: (to: number) => void;
  onToggle: () => void;
  onAdd?: (() => void) | undefined;
  addLabel?: string | undefined;
  children: ReactNode;
}) {
  const title = SECTION_TITLES[id];
  return (
    <SortableItem id={id} handleLabel={`Drag to reorder ${title}`}>
      {({ handle, isDragging }) => (
        <Card
          id={`section-${id}`}
          tabIndex={-1}
          className={cn(
            "focus:outline-none transition-all duration-200 motion-reduce:transition-none",
            hidden ? "border-dashed py-3" : "space-y-4",
            isDragging && LIFTED,
          )}
        >
          <div className="flex flex-wrap items-center gap-1">
            <div className="mr-auto flex min-w-0 items-center gap-1">
              {handle}
              {hidden ? (
                <>
                  <span className="truncate text-sm text-slate-600 dark:text-slate-400">
                    {title} - hidden from resume
                  </span>
                  <Badge className="ml-1">Not in resume</Badge>
                </>
              ) : (
                <CardTitle>{title}</CardTitle>
              )}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {!hidden && onAdd && (
                <>
                  <AddButton onAdd={onAdd} label={addLabel} />
                  <span
                    className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-800"
                    aria-hidden="true"
                  />
                </>
              )}
              <MoveButtons label={title} index={index} count={count} onMove={onMove} />
              <Button
                variant="ghost"
                size="sm"
                aria-label={hidden ? `Show ${title} on resume` : `Hide ${title} from resume`}
                aria-pressed={hidden}
                onClick={onToggle}
              >
                {hidden ? (
                  <Eye className="size-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="size-4" aria-hidden="true" />
                )}
                {hidden ? "Show" : "Hide"}
              </Button>
            </div>
          </div>
          {!hidden && children}
        </Card>
      )}
    </SortableItem>
  );
}

function Entry({
  label,
  onRemove,
  controls,
  lifted = false,
  children,
}: {
  label: string;
  onRemove: () => void;
  controls?: ReactNode;
  lifted?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "space-y-3 rounded-lg border border-slate-200 p-3 transition-shadow motion-reduce:transition-none dark:border-slate-800",
        lifted && LIFTED,
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      <div className="flex items-center gap-1">
        {controls}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Remove
        </Button>
      </div>
    </div>
  );
}

/** A drag-sortable list of entries; `label` names them for assistive tech ("role 2"). */
function EntryList({
  ids,
  label,
  onMove,
  onRemove,
  renderFields,
}: {
  ids: readonly string[];
  label: string;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  renderFields: (index: number) => ReactNode;
}) {
  const names = ids.map((_, i) => `${label} ${i + 1}`);
  return (
    <SortableList ids={ids} names={names} onMove={onMove} className="space-y-3">
      {ids.map((id, i) => {
        const name = `${label} ${i + 1}`;
        return (
          <SortableItem key={id} id={id} handleLabel={`Drag to reorder ${name}`}>
            {({ handle, isDragging }) => (
              <Entry
                label={name}
                lifted={isDragging}
                onRemove={() => {
                  onRemove(i);
                }}
                controls={
                  <>
                    {handle}
                    <MoveButtons
                      label={name}
                      index={i}
                      count={ids.length}
                      onMove={(to) => {
                        onMove(i, to);
                      }}
                    />
                  </>
                }
              >
                {renderFields(i)}
              </Entry>
            )}
          </SortableItem>
        );
      })}
    </SortableList>
  );
}

/** Selects one line of a multi-line field and scrolls it into view inside the textarea. */
function selectLine(el: HTMLTextAreaElement, line: number): void {
  const lines = el.value.split("\n");
  if (line < 0 || line >= lines.length) return;
  const start = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  el.setSelectionRange(start, start + (lines[line]?.length ?? 0));
  const ratio = el.value.length === 0 ? 0 : start / el.value.length;
  el.scrollTop = Math.max(0, el.scrollHeight * ratio - el.clientHeight / 2);
}

const reducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let certSeq = 0;
const nextCertId = (): string => `cert-${++certSeq}`;

export function ResumeForm() {
  const resume = useWizard((s) => s.resume);
  const setResume = useWizard((s) => s.setResume);
  const layout = useWizard((s) => s.layout);
  const setLayout = useWizard((s) => s.setLayout);
  const methods = useForm<Resume>({ defaultValues: resume ?? ResumeSchema.parse({}) });
  const { control, register, watch, setValue } = methods;

  useEffect(() => {
    const sub = watch((values) => {
      const parsed = ResumeSchema.safeParse(values);
      if (parsed.success) setResume(parsed.data);
    });
    return () => {
      sub.unsubscribe();
    };
  }, [watch, setResume]);

  // Lets the preview rewrite a field in place: the form is the source of truth while mounted.
  const { getValues } = methods;
  useEffect(() => {
    useFocusRequest.getState().setBridge({
      applyText: (fieldId, line, text, original) => {
        if (fieldId === "summary") {
          setValue("summary", text, { shouldDirty: true });
          return true;
        }
        const name = fieldId as `experience.${number}.bullets` | `projects.${number}.bullets`;
        if (!/^(experience|projects)\.\d+\.bullets$/.test(fieldId) || line === undefined) {
          return false;
        }
        const lines = [...((getValues(name) as string[] | undefined) ?? [])];
        let at = line;
        if (original !== undefined && lines[at] !== original) {
          at = lines.indexOf(original);
        }
        if (at < 0 || at >= lines.length) return false;
        lines[at] = text;
        setValue(name, lines, { shouldDirty: true });
        return true;
      },
    });
    return () => {
      useFocusRequest.getState().setBridge(null);
    };
  }, [getValues, setValue]);

  // Jump requests from the preview: unhide the section, then scroll to, focus and flash the field.
  const request = useFocusRequest((s) => s.request);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!request) return;
    const section = sectionOfField(request.fieldId);
    if (section && layout.hidden.includes(section)) {
      setLayout({ hidden: layout.hidden.filter((h) => h !== section) });
      return; // re-runs once the section has rendered its fields
    }
    let frame = 0;
    let tries = 0;
    const seek = (): void => {
      const el = document.getElementById(fieldElementId(request.fieldId));
      if (!el) {
        if (tries++ < 60) frame = requestAnimationFrame(seek);
        else useFocusRequest.getState().settle(request.nonce);
        return;
      }
      el.focus({ preventScroll: true });
      if (el instanceof HTMLTextAreaElement && request.line !== undefined) {
        selectLine(el, request.line);
      }
      el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
      el.classList.remove("field-flash");
      el.getBoundingClientRect(); // restart the animation when the same field is picked twice
      el.classList.add("field-flash");
      clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => {
        el.classList.remove("field-flash");
      }, 1500);
      useFocusRequest.getState().settle(request.nonce);
    };
    frame = requestAnimationFrame(seek);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [request, layout.hidden, setLayout]);

  const links = useFieldArray({ control, name: "basics.links" });
  const skills = useFieldArray({ control, name: "skills" });
  const experience = useFieldArray({ control, name: "experience" });
  const projects = useFieldArray({ control, name: "projects" });
  const education = useFieldArray({ control, name: "education" });

  // Certifications are plain strings, which field arrays can't hold, so keep stable row ids here.
  const certs = useWatch({ control, name: "certifications" }) as string[] | undefined;
  const certList = certs ?? [];
  const [certIdState, setCertIds] = useState<string[]>(() =>
    (resume?.certifications ?? []).map(nextCertId),
  );
  const certIds = certList.map((_, i) => certIdState[i] ?? `cert-fallback-${i}`);
  const setCerts = (values: string[], ids: string[]): void => {
    setValue("certifications", values, { shouldDirty: true });
    setCertIds(ids);
  };

  const order = normalizeOrder(layout.order);
  const moveSection = (from: number, to: number): void => {
    setLayout({ order: moveItem(order, from, to) });
  };
  const toggleSection = (id: SectionId): void => {
    setLayout({
      hidden: layout.hidden.includes(id)
        ? layout.hidden.filter((h) => h !== id)
        : [...layout.hidden, id],
    });
  };

  const sections: Record<SectionId, { addLabel?: string; onAdd?: () => void; body: ReactNode }> = {
    summary: {
      body: (
        <div>
          <Label htmlFor="f-summary">Summary (1-2 sentences)</Label>
          <Textarea id="f-summary" rows={3} className="mt-1" {...register("summary")} />
        </div>
      ),
    },
    skills: {
      addLabel: "Add group",
      onAdd: () => {
        skills.append({ category: "", items: [] });
      },
      body: (
        <EntryList
          ids={skills.fields.map((f) => f.id)}
          label="skill group"
          onMove={skills.move}
          onRemove={skills.remove}
          renderFields={(i) => (
            <>
              <Text name={`skills.${i}.category`} label={`Skill group ${i + 1} name`} />
              <CsvField
                name={`skills.${i}.items`}
                label={`Skill group ${i + 1} items (comma separated)`}
              />
            </>
          )}
        />
      ),
    },
    experience: {
      addLabel: "Add role",
      onAdd: () => {
        experience.append({ role: "", company: "", location: "", dates: "", bullets: [] });
      },
      body: (
        <EntryList
          ids={experience.fields.map((f) => f.id)}
          label="role"
          onMove={experience.move}
          onRemove={experience.remove}
          renderFields={(i) => (
            <>
              <Text name={`experience.${i}.role`} label={`Role ${i + 1} title`} />
              <Text name={`experience.${i}.company`} label={`Role ${i + 1} company`} />
              <Text name={`experience.${i}.location`} label={`Role ${i + 1} location`} />
              <Text name={`experience.${i}.dates`} label={`Role ${i + 1} dates`} />
              <div className="sm:col-span-2">
                <LinesField
                  name={`experience.${i}.bullets`}
                  label={`Role ${i + 1} bullets (one per line)`}
                  rows={5}
                />
              </div>
            </>
          )}
        />
      ),
    },
    projects: {
      addLabel: "Add project",
      onAdd: () => {
        projects.append({ name: "", tech: "", dates: "", link: "", bullets: [] });
      },
      body: (
        <EntryList
          ids={projects.fields.map((f) => f.id)}
          label="project"
          onMove={projects.move}
          onRemove={projects.remove}
          renderFields={(i) => (
            <>
              <Text name={`projects.${i}.name`} label={`Project ${i + 1} name`} />
              <Text name={`projects.${i}.tech`} label={`Project ${i + 1} tech`} />
              <Text name={`projects.${i}.dates`} label={`Project ${i + 1} dates`} />
              <Text name={`projects.${i}.link`} label={`Project ${i + 1} link`} />
              <div className="sm:col-span-2">
                <LinesField
                  name={`projects.${i}.bullets`}
                  label={`Project ${i + 1} bullets (one per line)`}
                />
              </div>
            </>
          )}
        />
      ),
    },
    education: {
      addLabel: "Add school",
      onAdd: () => {
        education.append({ school: "", degree: "", location: "", dates: "", details: "" });
      },
      body: (
        <EntryList
          ids={education.fields.map((f) => f.id)}
          label="school"
          onMove={education.move}
          onRemove={education.remove}
          renderFields={(i) => (
            <>
              <Text name={`education.${i}.school`} label={`School ${i + 1}`} />
              <Text name={`education.${i}.degree`} label={`School ${i + 1} degree`} />
              <Text name={`education.${i}.location`} label={`School ${i + 1} location`} />
              <Text name={`education.${i}.dates`} label={`School ${i + 1} dates`} />
              <div className="sm:col-span-2">
                <Text name={`education.${i}.details`} label={`School ${i + 1} details`} />
              </div>
            </>
          )}
        />
      ),
    },
    certifications: {
      addLabel: "Add certification",
      onAdd: () => {
        setCerts([...certList, ""], [...certIds, nextCertId()]);
      },
      body: (
        <EntryList
          ids={certIds}
          label="certification"
          onMove={(from, to) => {
            setCerts(moveItem(certList, from, to), moveItem(certIds, from, to));
          }}
          onRemove={(i) => {
            setCerts(
              certList.filter((_, k) => k !== i),
              certIds.filter((_, k) => k !== i),
            );
          }}
          renderFields={(i) => (
            <div className="sm:col-span-2">
              <Label htmlFor={`f-certifications-${i}`}>{`Certification ${i + 1}`}</Label>
              <Input
                id={`f-certifications-${i}`}
                className="mt-1"
                placeholder="e.g. AWS Certified Cloud Practitioner"
                value={certList[i] ?? ""}
                onChange={(e) => {
                  setValue(`certifications.${i}`, e.target.value, { shouldDirty: true });
                }}
              />
            </div>
          )}
        />
      ),
    },
  };

  return (
    <FormProvider {...methods}>
      <form
        className="space-y-4"
        aria-label="Resume editor"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <Section
          id="section-contact"
          title="Contact"
          onAdd={() => {
            links.append({ label: "", url: "" });
          }}
          addLabel="Add link"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Text name="basics.name" label="Full name" />
            <Text name="basics.email" label="Email" />
            <Text name="basics.phone" label="Phone" />
            <Text name="basics.location" label="Location" />
          </div>
          {links.fields.map((f, i) => (
            <Entry
              key={f.id}
              label={`link ${i + 1}`}
              onRemove={() => {
                links.remove(i);
              }}
            >
              <Text name={`basics.links.${i}.label`} label={`Link ${i + 1} label`} />
              <Text name={`basics.links.${i}.url`} label={`Link ${i + 1} URL`} />
            </Entry>
          ))}
        </Section>

        <SortableList
          ids={order}
          names={order.map((id) => SECTION_TITLES[id])}
          onMove={moveSection}
          className="space-y-4"
        >
          {order.map((id, i) => {
            const section = sections[id];
            return (
              <SortableSection
                key={id}
                id={id}
                index={i}
                count={order.length}
                hidden={layout.hidden.includes(id)}
                onMove={(to) => {
                  moveSection(i, to);
                }}
                onToggle={() => {
                  toggleSection(id);
                }}
                onAdd={section.onAdd}
                addLabel={section.addLabel}
              >
                {section.body}
              </SortableSection>
            );
          })}
        </SortableList>
      </form>
    </FormProvider>
  );
}
