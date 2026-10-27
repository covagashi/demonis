import { describe, expect, it } from "vitest";

import { deriveFightSettings } from "../../src/fight/viewSettings";
import { DEFAULT_SETTINGS } from "../../src/settings/index";

const combat = DEFAULT_SETTINGS.combat;

describe("deriveFightSettings (sprint 30 T6a)", () => {
  it("defaults are full, false, true, Alt and move range", () => {
    expect(deriveFightSettings(combat)).toEqual({
      resultMode: "full",
      creatures: false,
      advancedLos: true,
      selfCastKey: "Alt",
      showMoveRange: true,
    });
  });

  it("maps lightEndFight, highlightTargets, selfCastKey and showMoveRange", () => {
    expect(
      deriveFightSettings({
        ...combat,
        lightEndFight: true,
        highlightTargets: false,
        selfCastKey: "Shift",
        showMoveRange: false,
      }),
    ).toEqual({
      resultMode: "compact",
      creatures: false,
      advancedLos: false,
      selfCastKey: "Shift",
      showMoveRange: false,
    });
  });

  it("creatures needs creaturesMode > 0 and at least that many fighters", () => {
    const six = { ...combat, creaturesMode: 6 };
    expect(deriveFightSettings(six, 5).creatures).toBe(false);
    expect(deriveFightSettings(six, 6).creatures).toBe(true);
    expect(deriveFightSettings(six).creatures).toBe(true);
    expect(
      deriveFightSettings({ ...combat, creaturesMode: 0 }, 20).creatures,
    ).toBe(false);
  });
});
