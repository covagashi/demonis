/**
 * Sprint 29 T8: `WorldModel.edges` y `markers` (ampliación de C7) y sus diferencias
 * `overlay.edges` / `overlay.markers`. Líneas de `fixtures/golden/demonis/nav-edges.jsonl` y
 * `archimonster.jsonl` sobre el mapa 10000 del arnés de movimiento.
 */

import { describe, expect, it } from "vitest";

import { diffWorld, selectWorldModel } from "../../src/selectors/world";
import { makeFight } from "../helpers";
import { enterWorld } from "../movement/harness";
import { loadMapFixture } from "../rules/mapFixtures";

const GROUP_6 = "GM|+100;7;0;-6;2273;-3;1226^100;42;-1,-1,-1;0,0,0,0";
const GROUP_7 = "GM|+120;1;0;-7;2270;-3;1445^100;80;-1,-1,-1;0,0,0,0";

describe("world model overlays (sprint 29, T8)", () => {
  it("edges come from YEM of the current map and diff as overlay.edges", () => {
    const w = enterWorld({ id: "ov1" });
    const before = selectWorldModel(w.session.getState());
    expect(before.edges).toBeUndefined();
    w.emit("YEM|10000|bas:456,droite:376,gauche:247,haut:22");
    const after = selectWorldModel(w.session.getState());
    expect(after.edges).toEqual([
      { dir: "bottom", cell: 456 },
      { dir: "right", cell: 376 },
      { dir: "left", cell: 247 },
      { dir: "top", cell: 22 },
    ]);
    expect(diffWorld(before, after)).toEqual([
      { kind: "overlay.edges", edges: after.edges },
    ]);
    // Mismo estado: mismo modelo.
    expect(selectWorldModel(w.session.getState())).toBe(after);
    // Un `YEM` tardío de otro mapa no cambia nada.
    w.emit("YEM|7411|bas:456,haut:22");
    const late = selectWorldModel(w.session.getState());
    expect(late.edges).toBe(after.edges);
    expect(diffWorld(after, late)).toEqual([]);
  });

  it("markers follow YAM for groups on the map, by actorId", () => {
    const w = enterWorld({ id: "ov2" });
    w.emit(GROUP_6);
    w.emit(GROUP_7);
    const plain = selectWorldModel(w.session.getState());
    expect(plain.markers).toBeUndefined();
    w.emit("YAM|-7,-6");
    const marked = selectWorldModel(w.session.getState());
    expect(marked.markers).toEqual([
      { actorId: -7, kind: "archimonster" },
      { actorId: -6, kind: "archimonster" },
    ]);
    expect(diffWorld(plain, marked)).toContainEqual({
      kind: "overlay.markers",
      markers: marked.markers,
    });
    // El mismo `YAM` otra vez: los mismos arrays.
    w.emit("YAM|-7,-6");
    const again = selectWorldModel(w.session.getState());
    expect(again.markers).toBe(marked.markers);
    w.emit("YAM|-6");
    const one = selectWorldModel(w.session.getState());
    expect(diffWorld(marked, one)).toContainEqual({
      kind: "overlay.markers",
      markers: [{ actorId: -6, kind: "archimonster" }],
    });
    w.emit("YAM|");
    const none = selectWorldModel(w.session.getState());
    expect(none.markers).toBeUndefined();
    expect(diffWorld(one, none)).toContainEqual({
      kind: "overlay.markers",
      markers: [],
    });
  });

  it("a fight empties edges and markers", () => {
    const w = enterWorld({ id: "ov3" });
    w.emit("YEM|10000|haut:22");
    w.emit(GROUP_6);
    w.emit("YAM|-6");
    const state = w.session.getState();
    const out = selectWorldModel(state);
    expect(out.edges).toHaveLength(1);
    expect(out.markers).toHaveLength(1);
    const fighting = selectWorldModel({ ...state, fight: makeFight() });
    expect(fighting.edges).toBeUndefined();
    expect(fighting.markers).toBeUndefined();
    const diffs = diffWorld(out, fighting);
    expect(diffs).toContainEqual({ kind: "overlay.edges", edges: [] });
    expect(diffs).toContainEqual({ kind: "overlay.markers", markers: [] });
  });

  it("a new map is replaced without the old overlays", () => {
    const w = enterWorld({ id: "ov4" });
    w.emit("YEM|10000|haut:22");
    const before = selectWorldModel(w.session.getState());
    expect(before.edges).toHaveLength(1);
    const fx = loadMapFixture(10000);
    w.emit(`GDM|10000|${fx.date}|${fx.keyHex}`);
    const next = selectWorldModel(w.session.getState());
    expect(next.edges).toBeUndefined();
    const kinds = diffWorld(before, next).map((d) => d.kind);
    expect(kinds).toContain("map.replaced");
    expect(kinds).not.toContain("overlay.edges");
  });
});

describe("fight sword clips (sprint 50, T5)", () => {
  it("picks the Flash clip by team type and alignment (getTeamFileFromType)", () => {
    const w = enterWorld({ id: "pin2" });
    // Duelo de un ángel contra un demonio; recaudador contra un neutro; monstruos de alineación 1.
    w.emit("Gc+5;0|10;100;0;1|11;102;0;2");
    w.emit("Gc+6;5|12;200;0;-1|-3;202;3;-1");
    w.emit("Gc+7;4|13;250;0;0|-4;252;1;1");
    const pins = selectWorldModel(w.session.getState()).pins ?? [];
    const clips = pins.flatMap((p) =>
      p.kind === "swords" ? [[p.cell, p.clip]] : [],
    );
    expect(clips).toEqual([
      [100, 1],
      [102, 2],
      [200, 0],
      [202, 4],
      [250, 0],
      [252, 1],
    ]);
  });
});

describe("world model pins (sprint 47, H19 y H25)", () => {
  it("fight swords and ground objects become pins by cell and diff as overlay.pins", () => {
    const w = enterWorld({ id: "pin1" });
    const before = selectWorldModel(w.session.getState());
    expect(before.pins).toBeUndefined();
    w.emit("Gc+3;4|38;300;0;-1|-2;271;1;-1");
    w.emit("GDO+120;1234;0");
    const after = selectWorldModel(w.session.getState());
    expect(after.pins).toEqual([
      { kind: "item", cell: 120, templateId: 1234, park: false },
      { kind: "swords", cell: 271, fightId: 3, side: 1, clip: 3 },
      { kind: "swords", cell: 300, fightId: 3, side: 0, clip: 0 },
    ]);
    expect(diffWorld(before, after)).toContainEqual({
      kind: "overlay.pins",
      pins: after.pins,
    });
    expect(selectWorldModel(w.session.getState())).toBe(after);
    w.emit("Gc-3");
    const gone = selectWorldModel(w.session.getState());
    expect(gone.pins).toEqual([
      { kind: "item", cell: 120, templateId: 1234, park: false },
    ]);
  });
});
