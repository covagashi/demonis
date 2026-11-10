import { describe, expect, it } from "vitest";
import { parseSettings } from "../../src/settings/parse";
import { DEFAULT_SETTINGS } from "../../src/settings/schema";
import { DEFAULT_SHORTCUTS } from "../../src/shortcuts/index";

describe("parseSettings", () => {
  it("returns the defaults for empty input, with or without version", () => {
    for (const raw of [undefined, null, {}, { version: 1 }]) {
      const r = parseSettings(raw);
      expect(r.errors).toEqual([]);
      expect(r.settings).toEqual(DEFAULT_SETTINGS);
    }
    expect(DEFAULT_SETTINGS.chat.opacity).toBe(70);
    expect(DEFAULT_SETTINGS.combat.selfCastKey).toBe("Alt");
  });

  it("parseSettings: unknown keys dropped", () => {
    const r = parseSettings({
      version: 1,
      bogus: 1,
      audio: { music: 10, nope: true },
      shortcuts: { notAnAction: { main: null, alt: null } },
    });
    expect(r.errors).toEqual([]);
    expect(r.settings.audio.music).toBe(10);
    expect(r.settings).not.toHaveProperty("bogus");
    expect(r.settings.audio).not.toHaveProperty("nope");
    expect(r.settings.shortcuts).not.toHaveProperty("notAnAction");
  });

  it("parseSettings: out of range falls back with error", () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ audio: { master: 101 } }, "audio.master"],
      [{ audio: { master: -1 } }, "audio.master"],
      [{ audio: { music: 50.5 } }, "audio.music"],
      [{ chat: { opacity: 19 } }, "chat.opacity"],
      [{ combat: { creaturesMode: 65 } }, "combat.creaturesMode"],
      [{ combat: { selfCastKey: "Meta" } }, "combat.selfCastKey"],
      [{ display: { uiScale: 0.7 } }, "display.uiScale"],
      [{ display: { uiScale: 2.05 } }, "display.uiScale"],
      [{ display: { uiScale: 1.03 } }, "display.uiScale"],
      [{ display: { fpsCap: 120 } }, "display.fpsCap"],
      [{ general: { language: "de" } }, "general.language"],
      [{ general: { confirmDropItem: "yes" } }, "general.confirmDropItem"],
    ];
    for (const [raw, path] of cases) {
      const r = parseSettings(raw);
      expect(r.errors.map((e) => e.path)).toEqual([path]);
      const [section, key] = path.split(".") as [string, string];
      const defaults = DEFAULT_SETTINGS as unknown as Record<
        string,
        Record<string, unknown>
      >;
      const got = r.settings as unknown as Record<
        string,
        Record<string, unknown>
      >;
      expect(got[section]?.[key]).toBe(defaults[section]?.[key]);
    }
  });

  it("accepts the exact limits", () => {
    const r = parseSettings({
      audio: { master: 0, music: 100 },
      chat: { opacity: 20 },
      combat: { creaturesMode: 64, selfCastKey: "Shift" },
      display: { uiScale: 0.75, fpsCap: 0 },
    });
    expect(r.errors).toEqual([]);
    expect(
      parseSettings({ display: { uiScale: 2 } }).settings.display.uiScale,
    ).toBe(2);
    expect(parseSettings({ display: { uiScale: 1.05 } }).errors).toEqual([]);
    expect(r.settings.display.fpsCap).toBe(0);
    expect(r.settings.chat.opacity).toBe(20);
  });

  it("parseSettings: never throws on garbage", () => {
    const hostile = {
      get audio(): never {
        throw new Error("boom");
      },
    };
    const garbage: unknown[] = [
      42,
      "x",
      true,
      [],
      [1, 2],
      Symbol("s"),
      () => 1,
      { audio: 5, display: [], combat: null, chat: "x", general: 1 },
      { shortcuts: 5 },
      { shortcuts: { openInventory: 7 } },
      { shortcuts: { openInventory: { main: { key: 1 }, alt: null } } },
      { version: 2 },
      { rememberedAccount: 5 },
      { fight: 5, chat: { showTime: {} } },
      hostile,
    ];
    for (const raw of garbage) {
      expect(() => parseSettings(raw)).not.toThrow();
      const r = parseSettings(raw);
      expect(r.settings.version).toBe(1);
      expect(r.settings.audio.master).toBe(80);
    }
  });

  it("parseSettings: migrates sprint 16 and 18 keys", () => {
    const r = parseSettings({
      rememberedAccount: "ana",
      chat: { generalWarned: true, showTime: true },
      fight: {
        resultMode: "compact",
        creatures: true,
        advancedLos: false,
        selfCastKey: "Shift",
      },
    });
    expect(r.errors).toEqual([]);
    expect(r.settings.rememberedAccount).toBe("ana");
    expect(r.settings.chat).toEqual({
      timestamps: true,
      censorship: true,
      opacity: 70,
      generalWarned: true,
      bubbles: true,
    });
    expect(r.settings.chat).not.toHaveProperty("showTime");
    expect(r.settings).not.toHaveProperty("fight");
    expect(r.settings.combat.lightEndFight).toBe(true);
    expect(r.settings.combat.creaturesMode).toBe(1);
    expect(r.settings.combat.highlightTargets).toBe(false);
    expect(r.settings.combat.selfCastKey).toBe("Shift");
  });

  it("does not let legacy keys override the new ones", () => {
    const r = parseSettings({
      chat: { timestamps: false, showTime: true },
      combat: { lightEndFight: false, creaturesMode: 5 },
      fight: { resultMode: "compact", creatures: true },
    });
    expect(r.settings.chat.timestamps).toBe(false);
    expect(r.settings.combat.lightEndFight).toBe(false);
    expect(r.settings.combat.creaturesMode).toBe(5);
    const full = parseSettings({
      fight: { resultMode: "full", creatures: false },
    });
    expect(full.settings.combat.lightEndFight).toBe(false);
    expect(full.settings.combat.creaturesMode).toBe(0);
  });

  it("keeps valid shortcuts and resets invalid or fixed ones", () => {
    const custom = {
      main: { key: "KeyZ", ctrl: true, shift: false, alt: false },
      alt: null,
    };
    const r = parseSettings({
      shortcuts: {
        openInventory: custom,
        openSpells: {
          main: { key: "", ctrl: false, shift: false, alt: false },
          alt: null,
        },
      },
    });
    expect(r.settings.shortcuts.openInventory).toEqual(custom);
    expect(r.settings.shortcuts.openSpells).toEqual(
      DEFAULT_SHORTCUTS.openSpells,
    );
    expect(r.errors.map((e) => e.path)).toEqual(["shortcuts.openSpells"]);
  });

  it("keeps conflicts between actions without an error", () => {
    const same = DEFAULT_SHORTCUTS.openSpells?.main ?? null;
    const r = parseSettings({
      shortcuts: { openInventory: { main: same, alt: null } },
    });
    expect(r.errors).toEqual([]);
    expect(r.settings.shortcuts.openInventory?.main).toEqual(same);
  });

  it("resets a changed fixed action to its default with an error", () => {
    const r = parseSettings({
      shortcuts: { escape: { main: null, alt: null } },
    });
    expect(r.settings.shortcuts.escape).toEqual(DEFAULT_SHORTCUTS.escape);
    expect(r.errors.map((e) => e.path)).toEqual(["shortcuts.escape"]);
  });

  it("colorfulTactic defaults to false and accepts a boolean", () => {
    expect(parseSettings({}).settings.combat.colorfulTactic).toBe(false);
    const ok = parseSettings({ combat: { colorfulTactic: true } });
    expect(ok.errors).toEqual([]);
    expect(ok.settings.combat.colorfulTactic).toBe(true);
    const bad = parseSettings({ combat: { colorfulTactic: 1 } });
    expect(bad.settings.combat.colorfulTactic).toBe(false);
    expect(bad.errors.map((e) => e.path)).toContain("combat.colorfulTactic");
  });
});
