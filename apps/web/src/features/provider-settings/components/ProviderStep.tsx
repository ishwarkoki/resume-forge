import { zodResolver } from "@hookform/resolvers/zod";
import { PROVIDER_LIST, PROVIDERS, ProviderIdSchema } from "@resume-forge/core";
import { Eye, EyeOff, ExternalLink, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router";
import { z } from "zod";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardTitle } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { FieldError, FieldHint, Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { MIN_KEY_CHARS } from "@/stores/gating.ts";
import { useSettings } from "@/stores/settings.ts";

const FormSchema = z.object({
  provider: ProviderIdSchema,
  model: z.string(),
  apiKey: z
    .string()
    .trim()
    .min(MIN_KEY_CHARS, `That key looks too short (at least ${MIN_KEY_CHARS} characters).`),
  remember: z.boolean(),
});
type FormValues = z.infer<typeof FormSchema>;

export function ProviderStep() {
  const settings = useSettings();
  const [show, setShow] = useState(false);
  const {
    control,
    register,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    mode: "onBlur",
    defaultValues: {
      provider: settings.provider,
      model: settings.model,
      apiKey: settings.apiKey,
      remember: settings.remember,
    },
  });

  useEffect(() => {
    const sub = watch((v) => {
      const s = useSettings.getState();
      if (v.provider && v.provider !== s.provider) s.setProvider(v.provider);
      if (v.model !== undefined && v.model !== s.model) s.setModel(v.model);
      if (v.remember !== undefined && v.remember !== s.remember) s.setRemember(v.remember);
      if (v.apiKey !== undefined && v.apiKey !== s.apiKey) s.setApiKey(v.apiKey);
    });
    return () => {
      sub.unsubscribe();
    };
  }, [watch]);

  const provider = watch("provider");
  const info = PROVIDERS[provider];

  return (
    <div className="space-y-6 animate-rise">
      <h1 className="text-2xl font-semibold tracking-tight">Bring your own AI key</h1>
      <Card className="space-y-5">
        <CardTitle>3. AI provider</CardTitle>
        <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
          <Lock className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p>
            Your key stays in this browser tab and is sent only to the provider you pick. New to API
            keys?{" "}
            <Link
              to="/guide"
              className="font-medium text-accent-700 underline dark:text-accent-400"
            >
              Read the key guide
            </Link>
            .
          </p>
        </div>

        <div>
          <Label htmlFor="provider">Provider</Label>
          <Controller
            control={control}
            name="provider"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(v) => {
                  const parsed = ProviderIdSchema.safeParse(v);
                  if (!parsed.success) return;
                  // A model id from another provider would 404 here: start from the default.
                  setValue("model", "");
                  field.onChange(parsed.data);
                }}
              >
                <SelectTrigger id="provider" className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_LIST.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label} {p.free ? "(free tier)" : "(paid)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Badge tone={info.free ? "success" : "neutral"}>
              {info.free ? "Free tier" : "Paid"}
            </Badge>
            {info.strictFreeTier ? <Badge tone="neutral">Strict limits</Badge> : null}
            <a
              href={info.keyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-accent-700 underline dark:text-accent-400"
            >
              Get a {info.label} key <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </p>
          <p id="provider-limits" className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {info.limits}
          </p>
        </div>

        <div>
          <Label htmlFor="api-key">API key</Label>
          <div className="mt-1 flex gap-2">
            <Input
              id="api-key"
              type={show ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste your key"
              aria-invalid={errors.apiKey ? true : undefined}
              aria-describedby={errors.apiKey ? "api-key-error" : "api-key-hint"}
              {...register("apiKey")}
            />
            <Button
              variant="secondary"
              size="icon"
              aria-label={show ? "Hide API key" : "Show API key"}
              aria-pressed={show}
              onClick={() => {
                setShow((s) => !s);
              }}
            >
              {show ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </Button>
          </div>
          {errors.apiKey ? (
            <FieldError id="api-key-error">{errors.apiKey.message}</FieldError>
          ) : (
            <FieldHint id="api-key-hint">Kept for this tab only unless you opt in below.</FieldHint>
          )}
        </div>

        <div>
          <Label htmlFor="model">Model (optional)</Label>
          <Input
            id="model"
            className="mt-1"
            placeholder={info.defaultModel}
            aria-describedby="model-hint"
            {...register("model")}
          />
          <FieldHint id="model-hint">
            Leave empty to use {info.defaultModel}. Only type a model id from {info.label} if you
            want a different one.
          </FieldHint>
        </div>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-accent-600"
            {...register("remember")}
          />
          <span>
            Remember this key on this device
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Stores the key in localStorage. Only do this on a computer you trust.
            </span>
          </span>
        </label>
      </Card>
    </div>
  );
}
