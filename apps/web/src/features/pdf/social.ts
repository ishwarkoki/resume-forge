import type { Resume } from "@resume-forge/core";
import { toHref } from "./text.ts";

export type SocialKind = "github" | "linkedin" | "x" | "web";

export interface SocialLink {
  kind: SocialKind;
  /** What to show: a username (or a short host/path for other sites). */
  label: string;
  href: string;
}

const firstSegment = (path: string): string => path.split("/").find(Boolean) ?? "";

/**
 * Reads a profile link and returns the network and the user's handle, so a long URL can be shown
 * as a small icon plus "username". The full link stays clickable. Returns null if there is no URL.
 */
export function inferSocial(rawUrl: string): SocialLink | null {
  const input = rawUrl.trim();
  if (!input) return null;
  const href = toHref(input);
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "web", label: input.replace(/^https?:\/\//i, "").replace(/\/$/, ""), href };
  }
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  const path = decodeURIComponent(url.pathname);

  if (host === "github.com" || host.endsWith(".github.io")) {
    const user = host === "github.com" ? firstSegment(path) : host.split(".")[0];
    if (user) return { kind: "github", label: user, href };
  }
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    const parts = path.split("/").filter(Boolean);
    const handle =
      parts[0] === "in" || parts[0] === "company" || parts[0] === "pub" ? parts[1] : parts[0];
    if (handle) return { kind: "linkedin", label: handle, href };
  }
  if (host === "x.com" || host === "twitter.com") {
    const user = firstSegment(path);
    if (user) return { kind: "x", label: `@${user.replace(/^@/, "")}`, href };
  }
  const tail = path.replace(/\/+$/, "");
  return { kind: "web", label: `${host}${tail.length > 1 ? tail : ""}`, href };
}

export interface ContactParts {
  /** Email, phone, location: shown as text. */
  plain: { text: string; href?: string }[];
  socials: SocialLink[];
}

export function contactParts(b: Resume["basics"]): ContactParts {
  const plain: ContactParts["plain"] = [];
  const email = b.email.trim();
  if (email) plain.push({ text: email, href: `mailto:${email}` });
  if (b.phone.trim()) plain.push({ text: b.phone.trim() });
  if (b.location.trim()) plain.push({ text: b.location.trim() });
  const socials: SocialLink[] = [];
  for (const l of b.links) {
    const social = inferSocial(l.url);
    if (social) socials.push(social);
    else if (l.label.trim()) plain.push({ text: l.label.trim() });
  }
  return { plain, socials };
}

/** Average glyph width as a fraction of the font size; slightly generous so we err on compact. */
const AVG_GLYPH = 0.52;

/**
 * Would the full-text contact line (email | phone | location | full URLs) overflow one line?
 * An estimate is enough: when it is close, the compact form is the safer choice.
 */
export function contactOverflows(
  texts: readonly string[],
  fontSize: number,
  separator: string,
  availableWidth: number,
): boolean {
  const chars = texts.join(separator).length;
  return chars * fontSize * AVG_GLYPH > availableWidth;
}

/** Width of the compact line (details, then icon + username for each social) in one row. */
export function compactWidth(parts: ContactParts, fontSize: number, gap = 12): number {
  const iconAndGap = fontSize + 1 + 3;
  const widths = [
    ...parts.plain.map((p) => p.text.length * fontSize * AVG_GLYPH),
    ...parts.socials.map((s) => s.label.length * fontSize * AVG_GLYPH + iconAndGap),
  ];
  return widths.reduce((a, b) => a + b, 0) + Math.max(0, widths.length - 1) * gap;
}
