import type { StateStorage } from "zustand/middleware";

type Kind = "local" | "session";

function area(kind: Kind): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function safeGet(kind: Kind, key: string): string | null {
  try {
    return area(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(kind: Kind, key: string, value: string): boolean {
  try {
    const a = area(kind);
    if (!a) return false;
    a.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeRemove(kind: Kind, key: string): void {
  try {
    area(kind)?.removeItem(key);
  } catch {
    // storage unavailable
  }
}

/** zustand-compatible storage that never throws. */
export const safeLocalStorage: StateStorage = {
  getItem: (name) => safeGet("local", name),
  setItem: (name, value) => {
    safeSet("local", name, value);
  },
  removeItem: (name) => {
    safeRemove("local", name);
  },
};

export const STORAGE_KEYS = {
  settings: "rf.settings.v1",
  wizard: "rf.wizard.v1",
  apiKey: "rf.apiKey.v1",
  build: "rf.build.v1",
} as const;

/** API key: sessionStorage by default, localStorage only when the user opts in. */
export const keyStore = {
  load(): string {
    return safeGet("session", STORAGE_KEYS.apiKey) ?? safeGet("local", STORAGE_KEYS.apiKey) ?? "";
  },
  save(key: string, remember: boolean): void {
    if (!key) {
      keyStore.clear();
      return;
    }
    safeSet("session", STORAGE_KEYS.apiKey, key);
    if (remember) safeSet("local", STORAGE_KEYS.apiKey, key);
    else safeRemove("local", STORAGE_KEYS.apiKey);
  },
  clear(): void {
    safeRemove("session", STORAGE_KEYS.apiKey);
    safeRemove("local", STORAGE_KEYS.apiKey);
  },
};
