import { accentHex, type Layout, type TemplateId } from "@resume-forge/core";

export interface Theme {
  columns: 1 | 2;
  regular: string;
  bold: string;
  italic: string;
  /** Body size in pt. */
  body: number;
  nameSize: number;
  nameAlign: "center" | "left";
  nameColor: string;
  headingSize: number;
  headingColor: string;
  headingUpper: boolean;
  headingTracking: number;
  /** Colour of the rule under headings; null for none. */
  headingRule: string | null;
  muted: string;
  /** Harvard style puts the organisation before the role. */
  orgFirst: boolean;
  padX: number;
  padY: number;
  contactSeparator: string;
  /** Line-height multiplier. */
  leading: number;
  /** Multiplier for vertical gaps (section and entry spacing); 1 = normal. */
  space: number;
}

const TIMES = { regular: "Times-Roman", bold: "Times-Bold", italic: "Times-Italic" } as const;
const HELV = { regular: "Helvetica", bold: "Helvetica-Bold", italic: "Helvetica-Oblique" } as const;

export const THEMES: Readonly<Record<TemplateId, Theme>> = {
  classic: {
    columns: 1,
    ...TIMES,
    body: 10,
    nameSize: 21,
    nameAlign: "center",
    nameColor: "#000000",
    headingSize: 10.5,
    headingColor: "#000000",
    headingUpper: true,
    headingTracking: 0.8,
    headingRule: "#000000",
    muted: "#000000",
    orgFirst: false,
    padX: 40,
    padY: 32,
    contactSeparator: "  |  ",
    leading: 1.28,
    space: 1,
  },
  harvard: {
    columns: 1,
    ...TIMES,
    body: 10.5,
    nameSize: 18,
    nameAlign: "center",
    nameColor: "#000000",
    headingSize: 11.5,
    headingColor: "#000000",
    headingUpper: false,
    headingTracking: 0,
    headingRule: "#8a8a8a",
    muted: "#333333",
    orgFirst: true,
    padX: 54,
    padY: 44,
    contactSeparator: "  \u2022  ",
    leading: 1.28,
    space: 1,
  },
  modern: {
    columns: 1,
    ...HELV,
    body: 9.5,
    nameSize: 25,
    nameAlign: "left",
    nameColor: "#0f766e",
    headingSize: 9.5,
    headingColor: "#0f766e",
    headingUpper: true,
    headingTracking: 1.2,
    headingRule: "#d4d4d8",
    muted: "#52525b",
    orgFirst: false,
    padX: 42,
    padY: 36,
    contactSeparator: "   \u00b7   ",
    leading: 1.28,
    space: 1,
  },
  deedy: {
    columns: 2,
    ...HELV,
    body: 9,
    nameSize: 27,
    nameAlign: "left",
    nameColor: "#1d4ed8",
    headingSize: 9.5,
    headingColor: "#1d4ed8",
    headingUpper: true,
    headingTracking: 1,
    headingRule: null,
    muted: "#52525b",
    orgFirst: false,
    padX: 36,
    padY: 34,
    contactSeparator: "   \u00b7   ",
    leading: 1.28,
    space: 1,
  },
};

/**
 * The theme for a layout: the template's own look, with the chosen accent applied to the name and
 * section headings only (one role for colour). Classic's heading rule follows the accent too;
 * the other templates keep their neutral rules.
 */
export function themeFor(layout: Layout, scale = 1): Theme {
  const base = THEMES[layout.template];
  const accent = accentHex(layout.accent);
  const themed: Theme = accent
    ? {
        ...base,
        nameColor: accent,
        headingColor: accent,
        headingRule: layout.template === "classic" ? accent : base.headingRule,
      }
    : base;
  return scaleTheme(themed, scale);
}

/** Body text never goes below this when fitting; it is the smallest size that stays easy to read. */
export const MIN_BODY_PT = 9;
/** Margins never go below 0.4in. */
export const MIN_PAD_PT = 29;
const MIN_FIT_SCALE = 0.7;
const FIT_STEP = 0.03;

/** Candidate scales for fitting, largest first: 1, 0.97, ... down to MIN_FIT_SCALE. */
export const FIT_SCALES: readonly number[] = Array.from(
  { length: Math.round((1 - MIN_FIT_SCALE) / FIT_STEP) + 1 },
  (_, i) => Math.round((1 - i * FIT_STEP) * 100) / 100,
);

/**
 * Scales a theme to fit more on a page. Gaps and margins shrink with `scale`; text shrinks too but
 * body text stops at MIN_BODY_PT and margins at MIN_PAD_PT, so a dense resume stays readable.
 */
export function scaleTheme(t: Theme, scale: number): Theme {
  if (scale >= 1) return t;
  const text = Math.min(1, Math.max(scale, MIN_BODY_PT / t.body));
  return {
    ...t,
    body: Math.round(t.body * text * 100) / 100,
    nameSize: Math.round(t.nameSize * Math.max(text, 0.85) * 100) / 100,
    headingSize: Math.round(t.headingSize * text * 100) / 100,
    padX: Math.max(Math.min(t.padX, MIN_PAD_PT), t.padX * scale),
    padY: Math.max(Math.min(t.padY, MIN_PAD_PT), t.padY * scale),
    leading: Math.max(1.14, t.leading - (1 - scale) * 0.5),
    space: scale,
  };
}
