import { describe, expect, it } from "vitest";
import {
  DEFAULT_FIGHT_SETTINGS,
  readFightSettings,
} from "../../src/fight/settings";

describe("readFightSettings (sprint 18 T1)", () => {
  it("defaults are full, false, true and Alt", () => {
    expect(readFightSettings(undefined)).toEqual({
      resultMode: "full",
      creatures: false,
      advancedLos: true,
      selfCastKey: "Alt",
    });
    expect(readFightSettings(undefined)).toEqual(DEFAULT_FIGHT_SETTINGS);
  });

  it("keeps valid fields and replaces invalid ones", () => {
    expect(
      readFightSettings({
        resultMode: "compact",
        creatures: true,
        advancedLos: "no",
        selfCastKey: "Meta",
      }),
    ).toEqual({
      resultMode: "compact",
      creatures: true,
      advancedLos: true,
      selfCastKey: "Alt",
    });
  });
});
