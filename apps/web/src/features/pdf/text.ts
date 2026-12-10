import type { Resume } from "@resume-forge/core";

/**
 * Built-in PDF fonts (Times, Helvetica) cover Windows-1252 only. That keeps the PDF tiny and
 * ATS-friendly, but anything outside it needs to be simplified rather than rendered as tofu.
 */
const CP1252_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

const REPLACEMENTS: Readonly<Record<string, string>> = {
  "\u00a0": " ",
  "\u2009": " ",
  "\u200a": " ",
  "\u202f": " ",
  "\u2192": "->",
  "\u2190": "<-",
  "\u2265": ">=",
  "\u2264": "<=",
  "\u2713": "",
  "\u2714": "",
  "\u25cf": "\u2022",
  "\u25aa": "\u2022",
  "\u2023": "\u2022",
  "\u2212": "-",
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2215": "/",
};

const isWinAnsi = (c: string): boolean => {
  const code = c.codePointAt(0) ?? 0;
  return (
    code === 0x09 ||
    code === 0x0a ||
    (code >= 0x20 && code <= 0x7e) ||
    (code >= 0xa1 && code <= 0xff) ||
    CP1252_EXTRA.has(c)
  );
};

export interface Simplified {
  text: string;
  /** Distinct characters that could not be kept as-is (for a heads-up in the UI). */
  lost: string[];
}

export function simplifyForPdf(input: string): Simplified {
  const lost = new Set<string>();
  let out = "";
  for (const raw of input.normalize("NFC")) {
    const c = REPLACEMENTS[raw] ?? raw;
    for (const ch of c) {
      if (isWinAnsi(ch) || ch === " ") {
        out += ch;
        continue;
      }
      if (/[\u200b-\u200d\ufeff]/.test(ch)) continue; // zero-width: drop silently
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (base !== ch && Array.from(base).every(isWinAnsi)) {
        out += base;
      } else {
        lost.add(ch);
      }
    }
  }
  return { text: out, lost: [...lost] };
}

/** Deep-maps every string in a value through simplifyForPdf, collecting lost characters. */
export function simplifyDeep<T>(value: T, lost = new Set<string>()): { value: T; lost: string[] } {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const r = simplifyForPdf(v);
      for (const c of r.lost) lost.add(c);
      return r.text;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v !== null && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return { value: walk(value) as T, lost: [...lost] };
}

export interface ContactItem {
  text: string;
  href?: string;
}

const SAFE_SCHEME = /^(https?|mailto|tel):/i;

/** Only web, mail and phone links are clickable; anything else is treated as a bare host/path. */
export function toHref(url: string): string {
  const u = url.trim();
  return SAFE_SCHEME.test(u) ? u : `https://${u.replace(/^\/+/, "")}`;
}

export function contactItems(b: Resume["basics"]): ContactItem[] {
  const items: ContactItem[] = [];
  const email = b.email.trim();
  if (email) items.push({ text: email, href: `mailto:${email}` });
  if (b.phone.trim()) items.push({ text: b.phone.trim() });
  if (b.location.trim()) items.push({ text: b.location.trim() });
  for (const l of b.links) {
    const url = l.url.trim();
    const text = url || l.label.trim();
    if (!text) continue;
    items.push(url ? { text, href: toHref(url) } : { text });
  }
  return items;
}
