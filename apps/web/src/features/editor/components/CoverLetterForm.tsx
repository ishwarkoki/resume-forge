import { CoverLetterSchema, type CoverLetter } from "@resume-forge/core";
import { Plus, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Input, Textarea } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { useWizard } from "@/stores/wizard.ts";

export function CoverLetterForm() {
  const letter = useWizard((s) => s.coverLetter);
  const setCoverLetter = useWizard((s) => s.setCoverLetter);
  const { register, watch, setValue, getValues } = useForm<CoverLetter>({
    defaultValues: letter ?? CoverLetterSchema.parse({}),
  });

  useEffect(() => {
    const sub = watch((values) => {
      const parsed = CoverLetterSchema.safeParse(values);
      if (parsed.success) setCoverLetter(parsed.data);
    });
    return () => {
      sub.unsubscribe();
    };
  }, [watch, setCoverLetter]);

  const paragraphs = watch("paragraphs");

  return (
    <form
      className="space-y-4"
      aria-label="Cover letter editor"
      onSubmit={(e) => {
        e.preventDefault();
      }}
    >
      <Card className="space-y-3">
        <CardTitle>Letter details</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="cl-date">Date</Label>
            <Input id="cl-date" className="mt-1" {...register("date")} />
          </div>
          <div>
            <Label htmlFor="cl-salutation">Salutation</Label>
            <Input id="cl-salutation" className="mt-1" {...register("salutation")} />
          </div>
          <div>
            <Label htmlFor="cl-rname">Recipient name</Label>
            <Input id="cl-rname" className="mt-1" {...register("recipient.name")} />
          </div>
          <div>
            <Label htmlFor="cl-rtitle">Recipient title</Label>
            <Input id="cl-rtitle" className="mt-1" {...register("recipient.title")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="cl-rcompany">Company</Label>
            <Input id="cl-rcompany" className="mt-1" {...register("recipient.company")} />
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <CardTitle>Body</CardTitle>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setValue("paragraphs", [...getValues("paragraphs"), ""], { shouldDirty: true });
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add paragraph
          </Button>
        </div>
        {paragraphs.map((_, i) => (
          <div key={i} className="space-y-1">
            <Label htmlFor={`cl-p-${i}`}>Paragraph {i + 1}</Label>
            <Textarea id={`cl-p-${i}`} rows={5} {...register(`paragraphs.${i}`)} />
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Remove paragraph ${i + 1}`}
              onClick={() => {
                setValue(
                  "paragraphs",
                  getValues("paragraphs").filter((__, j) => j !== i),
                  { shouldDirty: true },
                );
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          </div>
        ))}
        <div>
          <Label htmlFor="cl-closing">Closing</Label>
          <Input id="cl-closing" className="mt-1" {...register("closing")} />
        </div>
      </Card>
    </form>
  );
}
