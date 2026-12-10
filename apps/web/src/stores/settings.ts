import { ProviderIdSchema, type ProviderId } from "@resume-forge/core";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { keyStore, safeLocalStorage, STORAGE_KEYS } from "@/lib/storage.ts";

const ThemeSchema = z.enum(["system", "light", "dark"]);
export type Theme = z.infer<typeof ThemeSchema>;

const PersistedSettingsSchema = z.object({
  provider: ProviderIdSchema.catch("gemini"),
  model: z.string().catch(""),
  remember: z.boolean().catch(false),
  theme: ThemeSchema.catch("dark"),
});

export interface SettingsState {
  provider: ProviderId;
  model: string;
  remember: boolean;
  theme: Theme;
  /** Bumped by resetAll so mounted forms remount with fresh defaults. */
  epoch: number;
  /** Held in memory; mirrored to sessionStorage (or localStorage when remember is on). */
  apiKey: string;
  setProvider: (p: ProviderId) => void;
  setModel: (m: string) => void;
  setApiKey: (k: string) => void;
  setRemember: (r: boolean) => void;
  setTheme: (t: Theme) => void;
  resetAll: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      provider: "gemini",
      model: "",
      remember: false,
      theme: "dark",
      epoch: 0,
      apiKey: keyStore.load(),
      setProvider: (provider) => {
        set({ provider });
      },
      setModel: (model) => {
        set({ model });
      },
      setApiKey: (apiKey) => {
        keyStore.save(apiKey, get().remember);
        set({ apiKey });
      },
      setRemember: (remember) => {
        set({ remember });
        keyStore.save(get().apiKey, remember);
      },
      setTheme: (theme) => {
        set({ theme });
      },
      resetAll: () => {
        keyStore.clear();
        set({ provider: "gemini", model: "", remember: false, apiKey: "", epoch: get().epoch + 1 });
      },
    }),
    {
      name: STORAGE_KEYS.settings,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (s) => ({
        provider: s.provider,
        model: s.model,
        remember: s.remember,
        theme: s.theme,
      }),
      merge: (persisted, current) => {
        const parsed = PersistedSettingsSchema.safeParse(persisted);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
