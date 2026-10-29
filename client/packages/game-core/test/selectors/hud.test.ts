import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import {
  explorerSubareaName,
  mapSubarea,
  mapZoneTitle,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMapInfo,
  selectMinimap,
  selectQuickBar,
  selectXpProgress,
} from "../../src/selectors/hud";
import type { SessionState } from "../../src/state/types";
import { feed, makeFight, makeFighter, packet, worldState } from "../helpers";
import { HUD_LANG } from "./hudLang";

/**
 * `As` con 42 bloques a cero salvo PA (efecto 111) y PM (efecto 128). Solo cambian los datos que
 * usa el HUD: experiencia, kamas, vida, energía y los totales de PA y PM.
 */
function asLine(
  o: {
    xp?: string;
    kamas?: number;
    hp?: string;
    energy?: string;
    ap?: number;
    mp?: number;
  } = {},
): string {
  const blocks = Array.from({ length: 42 }, () => "0,0,0,0,0");
  blocks[0] = `6,0,0,0,${o.ap ?? 6}`;
  blocks[1] = `3,0,0,0,${o.mp ?? 3}`;
  return `As${o.xp ?? "0,0,110"}|${o.kamas ?? 0}|0|0|0~0,0,1,0,0,0|${o.hp ?? "100,200"}|${o.energy ?? "10000,10000"}|0|100|${blocks.join("|")}|`;
}

function at(state: SessionState, line: string, now: number): SessionState {
  return reduce(state, packet(line), now);
}

describe("selectDisplayedHp", () => {
  const base = (): SessionState => {
    const s = at(worldState(), asLine({ hp: "100,200" }), 1000);
    return at(s, "ILS500", 1000);
  };

  it("selectDisplayedHp: adds one hp per interval", () => {
    const s = base();
    expect(selectDisplayedHp(s, 1000)).toEqual({ current: 100, max: 200 });
    expect(selectDisplayedHp(s, 1499)?.current).toBe(100);
    expect(selectDisplayedHp(s, 1500)?.current).toBe(101);
    expect(selectDisplayedHp(s, 3000)?.current).toBe(104);
  });

  it("selectDisplayedHp: caps at max", () => {
    expect(selectDisplayedHp(base(), 1000 + 500 * 10_000)).toEqual({
      current: 200,
      max: 200,
    });
  });

  it("selectDisplayedHp: rebases on new As", () => {
    const s = at(base(), asLine({ hp: "150,200" }), 2000);
    // Sin la base nueva saldrían 102 + 150 - 100; con ella, 150 exactos en el instante del `As`.
    expect(selectDisplayedHp(s, 2000)?.current).toBe(150);
    expect(selectDisplayedHp(s, 2499)?.current).toBe(150);
    expect(selectDisplayedHp(s, 2500)?.current).toBe(151);
  });

  it("selectDisplayedHp: changing the rate keeps the hp already regenerated", () => {
    // 1000 -> 3000 a 500 ms: +4; desde 3000 a 250 ms: +1 cada 250.
    const s = at(base(), "ILS250", 3000);
    expect(selectDisplayedHp(s, 3000)?.current).toBe(104);
    expect(selectDisplayedHp(s, 3250)?.current).toBe(105);
  });

  it("selectDisplayedHp: ILF0 stops the regeneration", () => {
    const s = at(base(), "ILF0", 2000);
    expect(selectDisplayedHp(s, 2000)?.current).toBe(102);
    expect(selectDisplayedHp(s, 90_000)?.current).toBe(102);
    expect(s.stats?.regen).toBeNull();
  });

  it("selectDisplayedHp: uses GTM in fight", () => {
    // Estado de pelea construido a mano (los parsers de `GTM` son del sprint 17, T2): el luchador
    // jugado es el personaje, con los datos que deja `GTM`.
    const b = base();
    const id = b.character?.id ?? 0;
    const s: SessionState = {
      ...b,
      fight: makeFight({
        fighters: new Map([
          [id, makeFighter(id, { hp: 30, hpMax: 80, ap: 8, mp: 4 })],
        ]),
      }),
    };
    expect(selectDisplayedHp(s, 90_000)).toEqual({ current: 30, max: 80 });
    expect(selectApMp(s)).toEqual({ ap: 8, mp: 4 });
  });

  it("selectDisplayedHp: in fight before GTM falls back to As max", () => {
    const b = base();
    const id = b.character?.id ?? 0;
    const s: SessionState = {
      ...b,
      fight: makeFight({
        fighters: new Map([[id, makeFighter(id, { hp: 30 })]]),
      }),
    };
    expect(selectDisplayedHp(s, 90_000)?.current).toBe(30);
    expect(selectDisplayedHp(s, 90_000)?.max).toBe(b.stats?.hp.max);
    expect(selectApMp(s)).toEqual(selectApMp(b));
  });

  it("selectDisplayedHp: null without stats", () => {
    expect(selectDisplayedHp(worldState(), 0)).toBeNull();
    expect(selectApMp(worldState())).toBeNull();
  });
});

describe("selectApMp", () => {
  it("takes the totals of blocks 111 and 128 of As", () => {
    const s = at(worldState(), asLine({ ap: 9, mp: 5 }), 0);
    expect(selectApMp(s)).toEqual({ ap: 9, mp: 5 });
  });
});

describe("selectXpProgress", () => {
  it("is the fraction between min and max", () => {
    const s = at(worldState(), asLine({ xp: "150,100,200" }), 0);
    expect(selectXpProgress(s)).toBe(0.5);
  });

  it("selectXpProgress: handles max equal min", () => {
    expect(selectXpProgress(at(worldState(), asLine({ xp: "0,0,0" }), 0))).toBe(
      1,
    );
    expect(
      selectXpProgress(at(worldState(), asLine({ xp: "5,10,10" }), 0)),
    ).toBe(1);
  });

  it("is 0 without stats and clamps to [0, 1]", () => {
    expect(selectXpProgress(worldState())).toBe(0);
    expect(
      selectXpProgress(at(worldState(), asLine({ xp: "500,100,200" }), 0)),
    ).toBe(1);
    expect(
      selectXpProgress(at(worldState(), asLine({ xp: "50,100,200" }), 0)),
    ).toBe(0);
  });
});

describe("selectBannerSheet", () => {
  it("collects name, class, level, pods, energy and kamas", () => {
    let s = at(worldState(), asLine({ kamas: 1234, energy: "7000,10000" }), 0);
    s = at(s, "Ow47|10099", 0);
    expect(selectBannerSheet(s, HUD_LANG)).toEqual({
      name: "Dcuno",
      className: "Yopuka",
      level: 1,
      pods: 47,
      podsMax: 10099,
      energy: 7000,
      energyMax: 10000,
      kamas: 1234,
    });
  });

  it("is null without a character", () => {
    expect(
      selectBannerSheet({ ...worldState(), character: null }, HUD_LANG),
    ).toBeNull();
  });
});

describe("selectMapInfo", () => {
  const onMap = (id: number): SessionState => {
    const s = worldState();
    return { ...s, map: s.map && { ...s.map, id } };
  };

  it("gives area, subarea and coordinates from the maps lang", () => {
    expect(selectMapInfo(onMap(7411), HUD_LANG)).toEqual({
      areaName: "Astrub",
      subareaName: "Ciudad de Astrub",
      x: 4,
      y: -19,
    });
  });

  it("mapSubarea gives the subarea of a map, or null (sprint 34)", () => {
    expect(mapSubarea(HUD_LANG, 7411)).toBe(95);
    expect(mapSubarea(HUD_LANG, 10273)).toBe(440);
    expect(mapSubarea(HUD_LANG, 999_999)).toBeNull();
  });

  it("drops area names that the lang gives as the text null (Frigost)", () => {
    const info = selectMapInfo(onMap(20605), HUD_LANG);
    expect(info).toEqual({
      areaName: "",
      subareaName: "La Bourgade",
      x: -78,
      y: -41,
    });
    expect(info && mapZoneTitle(info)).toBe("La Bourgade");
  });

  it("mapZoneTitle joins area and subarea and omits empty names", () => {
    expect(mapZoneTitle({ areaName: "Astrub", subareaName: "Ciudad" })).toBe(
      "Astrub (Ciudad)",
    );
    expect(mapZoneTitle({ areaName: "Astrub", subareaName: "" })).toBe(
      "Astrub",
    );
    expect(mapZoneTitle({ areaName: "null", subareaName: "null" })).toBe("");
  });

  it("mapZoneTitle omits a subarea containing // (MapsServersManager.as:55)", () => {
    expect(
      mapZoneTitle({
        areaName: "Incarnam",
        subareaName: "//Salida del templo",
      }),
    ).toBe("Incarnam");
    expect(
      mapZoneTitle({ areaName: "Incarnam", subareaName: "Zona //x" }),
    ).toBe("Incarnam");
  });

  it("explorerSubareaName hides a subarea starting with // (MapExplorer.as:699-704)", () => {
    expect(explorerSubareaName("//Salida del templo")).toBe("");
    expect(explorerSubareaName("Ciudad")).toBe("Ciudad");
    expect(explorerSubareaName("Zona //x")).toBe("Zona //x");
  });

  it("is null for a map outside the lang or without map", () => {
    expect(selectMapInfo(onMap(1), HUD_LANG)).toBeNull();
    expect(selectMapInfo({ ...worldState(), map: null }, HUD_LANG)).toBeNull();
  });
});

describe("selectMinimap", () => {
  const onMap = (id: number): SessionState => {
    const s = worldState();
    return { ...s, map: s.map && { ...s.map, id } };
  };

  it("selectMinimap: marks current and existing cells in superarea", () => {
    const cells = selectMinimap(onMap(10258), HUD_LANG, []);
    expect(cells).not.toBeNull();
    if (cells === null) return;
    expect(cells).toHaveLength(35);
    // Fila a fila, de arriba a la izquierda (dx -3, dy -2) a abajo a la derecha (dx 3, dy 2).
    expect(cells[0]).toMatchObject({ dx: -3, dy: -2, x: -4, y: 1 });
    expect(cells[34]).toMatchObject({ dx: 3, dy: 2, x: 2, y: 5 });
    const existing = cells.filter((c) => c.exists).map((c) => [c.x, c.y]);
    // (-1,3) es la actual y (-2,3) otro mapa de Incarnam; (0,2) y (0,3) son de Amakna.
    expect(existing).toEqual([
      [-2, 3],
      [-1, 3],
    ]);
    const current = cells.filter((c) => c.current);
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({ x: -1, y: 3, dx: 0, dy: 0 });
  });

  it("puts markers on their cell and ignores the ones outside the window", () => {
    const cells = selectMinimap(onMap(10258), HUD_LANG, [
      { x: -2, y: 3, kind: "hero" },
      { x: 0, y: 3, kind: "flag" },
      { x: 50, y: 50, kind: "flag" },
    ]);
    const marked = cells?.filter((c) => c.marker !== undefined);
    expect(marked?.map((c) => [c.x, c.y, c.marker])).toEqual([
      [-2, 3, "hero"],
      [0, 3, "flag"],
    ]);
  });

  it("is null for a map outside the lang", () => {
    expect(selectMinimap(onMap(1), HUD_LANG, [])).toBeNull();
  });
});

describe("selectQuickBar", () => {
  const withSpells = (): SessionState =>
    at(
      worldState(),
      "SL141~1~2;142~3~15;143~1~1f;144~1~_;145~1~14;146~1~16;",
      0,
    );

  it("selectQuickBar: spell page 2 covers 21 to 31", () => {
    const bar = selectQuickBar(withSpells(), "spells", 2);
    expect(bar).toHaveLength(20);
    expect(bar.slice(0, 11).map((s) => s.position)).toEqual([
      21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31,
    ]);
    expect(bar.slice(0, 11).every((s) => s.enabled)).toBe(true);
    expect(bar.slice(11).every((s) => !s.enabled && s.content === null)).toBe(
      true,
    );
    expect(bar[0]?.content).toEqual({ kind: "spell", spellId: 142, level: 3 });
    expect(bar[1]?.content).toEqual({ kind: "spell", spellId: 146, level: 1 });
    expect(bar[10]?.content).toEqual({ kind: "spell", spellId: 143, level: 1 });
    expect(bar[2]?.content).toBeNull();
  });

  it("spell page 1 covers 1 to 20 and skips spells without position", () => {
    const bar = selectQuickBar(withSpells(), "spells", 1);
    expect(bar.map((s) => s.position)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    expect(bar[1]?.content).toEqual({ kind: "spell", spellId: 141, level: 1 });
    expect(bar[19]?.content).toEqual({ kind: "spell", spellId: 145, level: 1 });
    expect(bar.filter((s) => s.content !== null)).toHaveLength(2);
  });

  it("item pages cover 1 to 20 and 21 to 30", () => {
    let s = at(worldState(), "OrA1;2411;7d#a#0#0#0d0+10", 0);
    s = at(s, "OrA22;-3;QS", 0);
    const p1 = selectQuickBar(s, "items", 1);
    const p2 = selectQuickBar(s, "items", 2);
    expect(p1[0]?.content).toEqual({
      kind: "item",
      templateId: 2411,
      effects: "7d#a#0#0#0d0+10",
    });
    expect(p2.slice(0, 10).map((x) => x.position)).toEqual([
      21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
    ]);
    expect(p2.slice(0, 10).every((x) => x.enabled)).toBe(true);
    expect(p2.slice(10).every((x) => !x.enabled)).toBe(true);
    expect(p2[1]?.content).toEqual({ kind: "quickSet", index: 3 });
  });
});

describe("hud reducers", () => {
  it("As fills stats, kamas and energy", () => {
    const s = feed(
      reduce,
      worldState(),
      [asLine({ kamas: 77, energy: "5000,10000" })],
      10,
    );
    expect(s.stats?.hp).toEqual({ current: 100, max: 200 });
    expect(s.stats?.energy).toEqual({ current: 5000, max: 10000 });
    expect(s.inventory.kamas).toBe(77);
    expect(s.stats?.regen).toBeNull();
  });

  it("SM, SR and SL keep the spell shortcuts", () => {
    let s = at(worldState(), "SL141~1~2;142~1~3;", 0);
    expect([...s.spells.shortcuts]).toEqual([
      [2, 141],
      [3, 142],
    ]);
    s = at(s, "SM141|20", 0);
    expect([...s.spells.shortcuts].sort((a, b) => a[0] - b[0])).toEqual([
      [3, 142],
      [20, 141],
    ]);
    s = at(s, "SR3", 0);
    expect([...s.spells.shortcuts]).toEqual([[20, 141]]);
    s = at(s, "SL141~1~_;", 0);
    expect(s.spells.shortcuts.size).toBe(0);
  });

  it("OrA and OrR keep the item shortcuts; Ow the pods", () => {
    let s = at(worldState(), "OrA3;2411;fx", 0);
    s = at(s, "OrA4;-2;QS", 0);
    expect(s.inventory.shortcuts.get(3)).toEqual({
      kind: "item",
      templateId: 2411,
      effects: "fx",
    });
    expect(s.inventory.shortcuts.get(4)).toEqual({
      kind: "quickSet",
      index: 2,
    });
    s = at(s, "OrR3", 0);
    expect(s.inventory.shortcuts.has(3)).toBe(false);
    s = at(s, "Ow5|10", 0);
    expect(s.inventory.pods).toEqual({ used: 5, max: 10 });
  });
});

describe("ILS before the first As", () => {
  it("keeps the rate and rebases on the As that follows", () => {
    // En la entrada al mundo `ILS2000` llega antes que `As` (fixtures/scenarios/bot-enter).
    let s = at(worldState(), "ILS2000", 1000);
    expect(s.stats?.regen).toEqual({ msPerHp: 2000, since: 1000 });
    s = at(s, asLine({ hp: "50,200" }), 1500);
    expect(s.stats?.regen).toEqual({ msPerHp: 2000, since: 1500 });
    expect(selectDisplayedHp(s, 3500)?.current).toBe(51);
  });
});
