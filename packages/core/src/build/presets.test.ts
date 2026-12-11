import { describe, expect, it } from "vitest";
import { LayoutSchema, SECTION_IDS } from "../schema/layout.ts";
import {
  DEFAULT_PRESET,
  PRESET_IDS,
  PresetIdSchema,
  SECTION_PRESETS,
  presetFor,
  presetLayout,
} from "./presets.ts";

describe("presets", () => {
  it("defaults to experienced", () => {
    expect(DEFAULT_PRESET).toBe("experienced");
    expect(PresetIdSchema.parse("student")).toBe("student");
    expect(PresetIdSchema.safeParse("nope").success).toBe(false);
  });
  it.each(PRESET_IDS)(
    "%s parses with LayoutSchema, covers every section, never hides certifications",
    (id) => {
      const l = presetLayout(id);
      const parsed = LayoutSchema.parse({ template: "classic", ...l });
      expect(parsed.order).toEqual(l.order);
      expect(parsed.hidden).toEqual(l.hidden);
      expect([...l.order].sort()).toEqual([...SECTION_IDS].sort());
      expect(l.hidden).not.toContain("certifications");
      expect(SECTION_PRESETS[id].label).toBeTruthy();
    },
  );
  it("presetLayout returns copies", () => {
    const l = presetLayout("student");
    l.order.pop();
    expect(presetLayout("student").order).toHaveLength(SECTION_IDS.length);
  });
  it("presetFor round-trips and reports custom", () => {
    for (const id of PRESET_IDS) {
      const l = presetLayout(id);
      expect(presetFor(l.order, l.hidden)).toBe(id);
    }
    const l = presetLayout("student");
    expect(presetFor([...l.order].reverse(), l.hidden)).toBe("custom");
    expect(presetFor(l.order, [])).toBe("custom");
    expect(presetFor(["summary"], [])).toBe("custom");
  });
});
