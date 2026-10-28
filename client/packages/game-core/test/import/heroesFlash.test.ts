import { describe, expect, it } from "vitest";

import {
  HEROES_FLASH_FILES,
  HEROES_LIMITS,
  importHeroesFlash,
  mergeRosters,
  parseControls,
  parsePreferences,
  parseRoster,
} from "../../src/index";

const F = HEROES_FLASH_FILES;
const m = (profileKey: string, character: string | number = "1") => ({
  profileKey,
  character,
  label: "Heroe",
});
const comp = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  members: [m("primary-1", "10"), m("secondary-2", "20")],
  ...extra,
});
const team = (compositions: unknown[], slots: unknown[] = []) => ({
  version: 1,
  schemaRevision: 2,
  slots,
  compositions,
});
const native = (s: string, k: number, c = 0, alt = false) => ({
  [`${s}_${alt ? "ALT" : "MAIN"}`]: { s, a: alt, k, c, i: "" },
});
const fileReport = (r: ReturnType<typeof importHeroesFlash>, file: string) =>
  r.report.find((x) => x.file === file);

describe("importHeroesFlash", () => {
  it("import keeps compositions within limits", () => {
    const many = Array.from({ length: 25 }, (_, i) => comp(`Equipo ${i}`));
    const bigMembers = comp("Grande", {
      members: Array.from({ length: 9 }, (_, i) =>
        m(i === 0 ? "primary-1" : `secondary-${i + 1}`, String(i + 1)),
      ),
    });
    const r = importHeroesFlash({ [F.roster]: team([bigMembers, ...many]) });
    expect(r.roster?.compositions.length).toBe(HEROES_LIMITS.compositions);
    expect(r.roster?.compositions.some((c) => c.name === "Grande")).toBe(false);
    const rep = fileReport(r, F.roster);
    expect(rep?.imported).toBe(HEROES_LIMITS.compositions);
    expect(rep?.skipped.length).toBe(
      1 + (25 - (HEROES_LIMITS.compositions - 0)),
    );
    expect(parseRoster(r.roster).ok).toBe(true);
    // numeric character ids (Flash does String(character)) are accepted
    const num = importHeroesFlash({
      [F.roster]: team([
        { name: "N", members: [m("primary-1", 10), m("secondary-2", 20)] },
      ]),
    });
    expect(num.roster?.compositions[0]?.members[0]?.character).toBe("10");
  });

  it("import refuses composition without primary", () => {
    const r = importHeroesFlash({
      [F.roster]: team([
        { name: "Sin principal", members: [m("secondary-2", "20")] },
        comp("Buena"),
      ]),
    });
    expect(r.roster?.compositions.map((c) => c.name)).toEqual(["Buena"]);
    const skipped = fileReport(r, F.roster)?.skipped ?? [];
    expect(skipped).toHaveLength(1);
    expect(skipped[0]?.path).toContain("Sin principal");
    expect(skipped[0]?.reason).toContain("principal");
  });

  it("import maps native shortcut by flashId", () => {
    const r = importHeroesFlash({
      [F.settings]: {
        version: 1,
        options: {},
        // K=75 con Ctrl; SHOWTRIGGERS es la acción `showTriggers`
        shortcuts: {
          ...native("SHOWTRIGGERS", 75, 1),
          ...native("SHOWTRIGGERS", -1, 0, true),
          ...native("NOEXISTE", 65, 0),
          ...native("HIDESPRITES", 250, 0),
        },
      },
    });
    expect(r.settingsPatch.shortcuts?.showTriggers).toEqual({
      main: { key: "K", ctrl: true, shift: false, alt: false },
      alt: null,
    });
    const skipped = fileReport(r, F.settings)?.skipped ?? [];
    expect(skipped.map((s) => s.path)).toEqual(
      expect.arrayContaining([
        "shortcuts.NOEXISTE_MAIN",
        "shortcuts.HIDESPRITES_MAIN",
      ]),
    );
    expect(
      skipped.find((s) => s.path.endsWith("HIDESPRITES_MAIN"))?.reason,
    ).toContain("keyCode 250");
  });

  it("import skips unknown option with reason", () => {
    const r = importHeroesFlash({
      [F.settings]: {
        version: 1,
        options: {
          FightAnimations: false,
          DemonisHideFightResult: true,
          DemonisFightCreatures: true,
          DemonisHideLevelPopup: "si",
          Inventada: 3,
          Aura: 2,
        },
        shortcuts: {},
      },
    });
    expect(r.settingsPatch.combat).toEqual({
      fightAnimations: false,
      hideFightResult: true,
      creaturesMode: 1,
    });
    const skipped = fileReport(r, F.settings)?.skipped ?? [];
    const by = (p: string) => skipped.find((s) => s.path === p)?.reason;
    expect(by("options.Inventada")).toBe("opción desconocida");
    expect(by("options.Aura")).toBe("sin equivalente en este cliente");
    expect(by("options.DemonisHideLevelPopup")).toBe("valor no válido");
  });

  it("import never touches secrets", () => {
    const r = importHeroesFlash({
      [F.roster]: team(
        [comp("E", { password: "x", token: "t" })],
        [
          {
            profileKey: "primary-1",
            label: "P",
            password: "secreta",
            secret: "s",
          },
        ],
      ),
      [F.settings]: {
        version: 1,
        options: { password: "pw", token: "tk", rememberedAccount: "cuenta" },
        rememberedAccount: "cuenta",
        password: "pw",
        shortcuts: {},
      },
      [F.preferences]: { version: 1, selected: [], password: "pw" },
    });
    const { report: _report, ...imported } = r;
    const json = JSON.stringify(imported);
    expect(json).not.toMatch(/secreta|"pw"|"tk"|cuenta|password|token|secret/i);
    expect("rememberedAccount" in r.settingsPatch).toBe(false);
    const skipped = fileReport(r, F.settings)?.skipped ?? [];
    expect(skipped.map((s) => s.path)).toEqual(
      expect.arrayContaining([
        "options.password",
        "options.token",
        "options.rememberedAccount",
      ]),
    );
  });

  it("import merge keeps existing names", () => {
    const existing = parseRoster(
      team(
        [comp("A", { loot: false }), comp("B")],
        [{ profileKey: "primary-1", label: "Mia" }],
      ),
    );
    const incoming = importHeroesFlash({
      [F.roster]: team(
        [comp("A", { loot: true }), comp("C")],
        [
          { profileKey: "primary-1", label: "Flash" },
          { profileKey: "secondary-2", label: "Dos" },
        ],
      ),
    }).roster;
    if (!existing.ok || incoming === null) throw new Error("setup");
    const { roster, skipped } = mergeRosters(existing.value, incoming);
    expect(roster.compositions.map((c) => c.name)).toEqual(["A", "B", "C"]);
    expect(roster.compositions[0]?.loot).toBe(false);
    expect(roster.slots.map((s) => [s.profileKey, s.label])).toEqual([
      ["primary-1", "Mia"],
      ["secondary-2", "Dos"],
    ]);
    expect(skipped).toHaveLength(1);
    // límite de 20 también al combinar
    const full = parseRoster(
      team(Array.from({ length: 20 }, (_, i) => comp(`X${i}`))),
    );
    if (!full.ok) throw new Error("setup");
    const merged = mergeRosters(full.value, incoming);
    expect(merged.roster.compositions).toHaveLength(HEROES_LIMITS.compositions);
  });

  it("passes preferences and controls through their validators", () => {
    const r = importHeroesFlash({
      [F.preferences]: {
        version: 1,
        selected: [{ profile: "primary-1", character: 10 }],
        master: null,
        groups: [],
        loot: false,
        follow: {
          enabled: true,
          resume: false,
          formation: "line",
          graphics: "light",
          members: [],
        },
      },
      [F.controls]: {
        next: "Alt+Right",
        previous: "Alt+Left",
        slots: [
          "Alt+1",
          "Alt+2",
          "Alt+3",
          "Alt+4",
          "Alt+5",
          "Alt+6",
          "Alt+7",
          "Alt+8",
        ],
      },
    });
    expect(r.preferences?.loot).toBe(false);
    expect(r.preferences?.selected[0]?.character).toBe("10");
    expect(parsePreferences(r.preferences).ok).toBe(true);
    expect(parseControls(r.controls).ok).toBe(true);
    const bad = importHeroesFlash({
      [F.preferences]: { version: 2 },
      [F.controls]: { next: "Alt+Right", previous: "Alt+Right", slots: [] },
    });
    expect(bad.preferences).toBeNull();
    expect(bad.controls).toBeNull();
    expect(
      bad.report.every((x) => x.imported === 0 && x.skipped.length === 1),
    ).toBe(true);
  });

  it("drops imported shortcuts that conflict with Heroes controls", () => {
    // Alt+Right de Héroes = ArrowRight con Alt; SHOWTRIGGERS no puede tomarlo
    const r = importHeroesFlash({
      [F.settings]: {
        version: 1,
        options: {},
        shortcuts: native("SHOWTRIGGERS", 39, 4),
      },
    });
    expect(r.settingsPatch.shortcuts).toBeUndefined();
    expect(fileReport(r, F.settings)?.skipped[0]?.reason).toContain("choca");
  });
});
