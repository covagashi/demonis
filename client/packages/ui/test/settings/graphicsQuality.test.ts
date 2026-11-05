import { createFakeClock, DEFAULT_SETTINGS } from "@dc/game-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  applyGraphicsTier,
  syncGraphicsQuality,
} from "../../src/settings/graphicsQuality";
import { createSettingsStore } from "../../src/settings/store";
import {
  getSettings,
  installSettingsStore,
  setSetting,
} from "../../src/settings/useSettings";

let off: () => void = () => {};

beforeEach(async () => {
  const store = createSettingsStore(undefined, createFakeClock(0));
  installSettingsStore(store);
  await store.load();
  off = syncGraphicsQuality();
});

afterEach(() => {
  off();
  installSettingsStore(undefined);
});

describe("graphics quality", () => {
  it("applying a tier writes its values and keeps the tier", () => {
    applyGraphicsTier("low");
    const s = getSettings();
    expect(s.display).toMatchObject({
      quality: "low",
      fpsCap: 30,
      renderScale: 0.5,
      decorAnimations: false,
      dayNight: false,
      textureMemory: 128,
    });
    expect(s.combat.spellEffects).toBe(false);
  });

  it("touching one setting turns a tier into custom, and matching values bring it back", () => {
    applyGraphicsTier("medium");
    setSetting("display.renderScale", 1);
    expect(getSettings().display.quality).toBe("custom");
    setSetting("display.renderScale", 0.75);
    expect(getSettings().display.quality).toBe("medium");
  });

  it("leaves auto alone until the first measure picks a tier", () => {
    expect(getSettings().display.quality).toBe(
      DEFAULT_SETTINGS.display.quality,
    );
    setSetting("display.renderScale", 0.5);
    expect(getSettings().display.quality).toBe("auto");
  });
});
