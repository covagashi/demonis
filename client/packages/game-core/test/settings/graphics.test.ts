import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  GRAPHICS_PRESETS,
  matchingTier,
  parseSettings,
  presetSettings,
  tierForFps,
} from "../../src/index";

describe("graphics presets", () => {
  it("picks the tier from the first fps measure", () => {
    expect(tierForFps(60)).toBe("high");
    expect(tierForFps(50)).toBe("high");
    expect(tierForFps(49.9)).toBe("medium");
    expect(tierForFps(30)).toBe("medium");
    expect(tierForFps(29)).toBe("low");
    expect(tierForFps(Number.NaN)).toBe("low");
  });

  it("writes the preset values and the tier as quality", () => {
    const low = presetSettings("low");
    expect(low.display).toEqual({
      fpsCap: 30,
      renderScale: 0.5,
      decorAnimations: false,
      dayNight: false,
      textureMemory: 128,
      quality: "low",
    });
    expect(low.combat).toEqual({ spellEffects: false });
  });

  it("recognises a preset and calls anything else custom", () => {
    for (const tier of ["low", "medium", "high"] as const) {
      const { display, combat } = presetSettings(tier);
      expect(matchingTier(display, combat)).toBe(tier);
    }
    const high = presetSettings("high");
    expect(
      matchingTier({ ...high.display, renderScale: 0.75 }, high.combat),
    ).toBe("custom");
    expect(
      matchingTier(DEFAULT_SETTINGS.display, DEFAULT_SETTINGS.combat),
    ).toBe("custom");
  });

  it("presets only use values the schema accepts", () => {
    for (const tier of ["low", "medium", "high"] as const) {
      const { display, combat } = presetSettings(tier);
      const parsed = parseSettings({
        ...DEFAULT_SETTINGS,
        display: { ...DEFAULT_SETTINGS.display, ...display },
        combat: { ...DEFAULT_SETTINGS.combat, ...combat },
      });
      expect(parsed.errors).toEqual([]);
      expect(parsed.settings.display.quality).toBe(tier);
    }
    expect(GRAPHICS_PRESETS.high.renderScale).toBe(1);
  });

  it("defaults start in auto with the high look", () => {
    expect(DEFAULT_SETTINGS.display.quality).toBe("auto");
    expect(DEFAULT_SETTINGS.display.renderScale).toBe(1);
    expect(DEFAULT_SETTINGS.combat.spellEffects).toBe(true);
  });
});
