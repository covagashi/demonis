import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { createSession } from "../../src/session/createSession";
import {
  selectCanMoveAllDirections,
  selectMapGrid,
} from "../../src/state/selectors";
import type { SessionState } from "../../src/state/types";
import {
  charPickState,
  deepFreeze,
  feed,
  KEY,
  LOGIN_OK,
  SELECT_AND_ENTER,
  TICKET_AND_LIST,
  worldState,
} from "../helpers";
import { loadMapFixture, plainOf } from "../rules/mapFixtures";
import { createFakeTransport } from "../session/fakeTransport";

/** Entra al mundo con el `GDM` corto del mapa 10000 (clave real del fixture) y sin `GDK`. */
function enteringMap10000(): SessionState {
  const fx = loadMapFixture(10000);
  return feed(reduce, charPickState(), [
    SELECT_AND_ENTER[0],
    SELECT_AND_ENTER[1],
    `GDM|10000|${fx.date}|${fx.keyHex}`,
  ]);
}

function gdmFull(id: number, data: string, w = 15, h = 17): string {
  const fx = loadMapFixture(id);
  return `GDM|${id}|${fx.date}||${w}|${h}|341|128|0|1|1|${data}|1`;
}

/** Mapa 10000 completo y cargado (rejilla de 479 celdas). */
function world10000(): SessionState {
  return feed(reduce, enteringMap10000(), [
    gdmFull(10000, plainOf(10000)),
    "GDK",
  ]);
}

describe("GDF reducer (sprint 12 T2)", () => {
  it("reduce: GDF stores frames and interactivity per cell", () => {
    const base = deepFreeze(world10000());
    const next = feed(reduce, base, ["GDF|170;2;1|230;3;0"]);
    expect(next.map?.objectFrames).toEqual(
      new Map([
        [170, 2],
        [230, 3],
      ]),
    );
    expect(next.map?.objectInteractive).toEqual(
      new Map([
        [170, true],
        [230, false],
      ]),
    );
    // La rejilla se conserva por referencia.
    expect(selectMapGrid(next)?.cells).toBe(selectMapGrid(base)?.cells);
    // El de pelea (con "|" final) suma entradas; el vacío no cambia nada.
    const fight = feed(reduce, next, ["GDF|294;1;0|336;1;0|"]);
    expect(fight.map?.objectFrames.size).toBe(4);
    expect(feed(reduce, next, ["GDF"])).toBe(next);
  });

  it("GDF keeps previous interactive when flag missing", () => {
    const first = feed(reduce, world10000(), ["GDF|294;1;1"]);
    const door = feed(reduce, first, ["GDF|294;2|309;2"]);
    expect(door.map?.objectFrames.get(294)).toBe(2);
    expect(door.map?.objectInteractive.get(294)).toBe(true);
    // La puerta nueva (309) no tiene entrada de interactividad.
    expect(door.map?.objectInteractive.has(309)).toBe(false);
    // Dentro de un mismo GDF gana la última entrada.
    const last = feed(reduce, world10000(), ["GDF|7;1;1|7;4;0"]);
    expect(last.map?.objectFrames.get(7)).toBe(4);
    expect(last.map?.objectInteractive.get(7)).toBe(false);
  });

  it("GDF before the full map survives GDM full", () => {
    const withFrames = feed(reduce, enteringMap10000(), [
      "GDF|170;2;1|230;3;0",
    ]);
    expect(withFrames.map?.objectFrames.get(170)).toBe(2);
    expect(selectMapGrid(withFrames)).toBeNull();
    const full = feed(reduce, withFrames, [gdmFull(10000, plainOf(10000))]);
    expect(selectMapGrid(full)?.cellCount).toBe(479);
    expect(full.map?.objectFrames).toBe(withFrames.map?.objectFrames);
    expect(full.map?.objectInteractive.get(230)).toBe(false);
    // También con el GDM completo erróneo (cabecera con error).
    const fx = loadMapFixture(10000);
    const bad = feed(reduce, withFrames, [
      gdmFull(10000, `${fx.mapDataHex.slice(0, -2)}!!`),
    ]);
    expect(bad.map).toMatchObject({ error: expect.any(String) });
    expect(bad.map?.objectFrames.get(170)).toBe(2);
  });

  it("GDM short clears object frames", () => {
    const fx = loadMapFixture(10000);
    const withFrames = feed(reduce, world10000(), ["GDF|170;2;1"]);
    expect(withFrames.map?.objectFrames.size).toBe(1);
    // Mismo mapa repetido: también se vacían (el servidor reenvía el GDF completo tras GI).
    const again = feed(reduce, withFrames, [
      `GDM|10000|${fx.date}|${fx.keyHex}`,
    ]);
    expect(again.map?.objectFrames.size).toBe(0);
    expect(again.map?.objectInteractive.size).toBe(0);
    const other = feed(reduce, withFrames, ["GDM|6|0804030913|aabb"]);
    expect(other.map?.objectFrames.size).toBe(0);
    expect(other.map?.objectInteractive.size).toBe(0);
  });

  it("reduce: GDF without map or outside entering and world is ignored", () => {
    const pick = charPickState();
    expect(feed(reduce, pick, ["GDF|1;1;1"])).toBe(pick);
    const noMap = feed(reduce, charPickState(), SELECT_AND_ENTER.slice(0, 2));
    expect(noMap.map).toBeNull();
    expect(feed(reduce, noMap, ["GDF|1;1;1"])).toBe(noMap);
  });

  it("reduce: GDF without changes returns the same state", () => {
    const stored = feed(reduce, world10000(), ["GDF|170;2;1|230;3"]);
    expect(feed(reduce, stored, ["GDF|170;2;1"])).toBe(stored);
    expect(feed(reduce, stored, ["GDF|170;2|230;3"])).toBe(stored);
    expect(feed(reduce, stored, ["GDF|170;3"])).not.toBe(stored);
  });
});

describe("map reducer (sprint 11)", () => {
  it("reduce: GDM full adds the grid to the header and keeps keyHex and loaded", () => {
    const fx = loadMapFixture(10000);
    const entering = deepFreeze(enteringMap10000());
    expect(entering.map).toEqual({
      id: 10000,
      date: fx.date,
      keyHex: fx.keyHex,
      loaded: false,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    });
    expect(selectMapGrid(entering)).toBeNull();

    const full = feed(reduce, entering, [gdmFull(10000, plainOf(10000))]);
    const grid = selectMapGrid(full);
    expect(grid).not.toBeNull();
    expect(grid).toMatchObject({
      id: 10000,
      date: fx.date,
      keyHex: fx.keyHex,
      loaded: false,
      width: 15,
      height: 17,
      cellCount: 479,
      irregular: false,
      backgroundId: 341,
      musicId: 128,
      outdoor: true,
      capabilities: 1,
    });
    expect(grid?.cells).toHaveLength(479);
    expect(full.map).not.toHaveProperty("error");

    // GDK después: la rejilla y la clave se conservan y `loaded` pasa a true.
    const world = feed(reduce, full, ["GDK"]);
    expect(world.phase).toBe("world");
    expect(selectMapGrid(world)?.loaded).toBe(true);
    expect(selectMapGrid(world)?.cells).toBe(grid?.cells);
  });

  it("reduce: GDM full arriving after GDK keeps loaded", () => {
    const loaded = feed(reduce, enteringMap10000(), ["GDK"]);
    expect(loaded.map?.loaded).toBe(true);
    const full = feed(reduce, loaded, [gdmFull(10000, plainOf(10000))]);
    expect(selectMapGrid(full)?.loaded).toBe(true);
  });

  it("reduce: a new GDM short drops the previous grid", () => {
    const full = feed(reduce, enteringMap10000(), [
      gdmFull(10000, plainOf(10000)),
    ]);
    expect(selectMapGrid(full)).not.toBeNull();
    const next = feed(reduce, full, ["GDM|6|0804030913|aabb"]);
    expect(next.map).toEqual({
      id: 6,
      date: "0804030913",
      keyHex: "aabb",
      loaded: false,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    });
    expect(selectMapGrid(next)).toBeNull();
  });

  it("reduce: GDM full of another map is ignored", () => {
    const entering = enteringMap10000();
    const stale = feed(reduce, entering, [gdmFull(6, plainOf(6))]);
    expect(stale).toBe(entering);
  });

  it("reduce: GDM full outside entering and world is ignored", () => {
    const state = charPickState();
    expect(feed(reduce, state, [gdmFull(10000, plainOf(10000))])).toBe(state);
  });

  it("reduce: GDM full still encrypted decrypts with the key of the short GDM", () => {
    const fx = loadMapFixture(10000);
    const full = feed(reduce, enteringMap10000(), [
      gdmFull(10000, fx.mapDataHex),
    ]);
    expect(selectMapGrid(full)?.cells).toHaveLength(479);
  });

  it("reduce: undecodable GDM full keeps the header with an error and no grid", () => {
    const fx = loadMapFixture(10000);
    const bad = feed(reduce, enteringMap10000(), [
      gdmFull(10000, `${fx.mapDataHex.slice(0, -2)}!!`),
    ]);
    expect(selectMapGrid(bad)).toBeNull();
    expect(bad.map).toMatchObject({ id: 10000, loaded: false });
    expect(typeof (bad.map as { error?: string }).error).toBe("string");
  });

  it("reduce: irregular map 7787 is flagged and keeps every cell", () => {
    const fx = loadMapFixture(7787);
    const state = feed(reduce, charPickState(), [
      SELECT_AND_ENTER[0],
      SELECT_AND_ENTER[1],
      `GDM|7787|${fx.date}|${fx.keyHex}`,
      gdmFull(7787, plainOf(7787), 8, 12),
    ]);
    expect(selectMapGrid(state)).toMatchObject({
      width: 8,
      height: 12,
      cellCount: 180,
      irregular: true,
    });
  });
});

describe("restrictions (AR)", () => {
  it("reduce: AR after ASK sets restrictions and the selector", () => {
    const world = worldState();
    expect(world.character?.restrictions).toBe(0);
    expect(selectCanMoveAllDirections(world)).toBe(false);
    const all = feed(reduce, deepFreeze(world), ["AR6bk"]);
    expect(all.character?.restrictions).toBe(8192);
    expect(selectCanMoveAllDirections(all)).toBe(true);
    // El último gana: AR3K (128, sin 0x2000) deja solo 4 direcciones.
    const four = feed(reduce, all, ["AR3K"]);
    expect(four.character?.restrictions).toBe(128);
    expect(selectCanMoveAllDirections(four)).toBe(false);
    // Un AR repetido devuelve el mismo estado.
    expect(feed(reduce, all, ["AR6bk"])).toBe(all);
  });

  it("reduce: AR before the character exists is ignored", () => {
    const state = charPickState();
    expect(feed(reduce, state, ["AR3K"])).toBe(state);
    expect(selectCanMoveAllDirections(state)).toBe(false);
  });

  it("reduce: a second ASK in the world keeps the restrictions", () => {
    const all = feed(reduce, worldState(), ["AR6bk"]);
    const again = feed(reduce, all, [SELECT_AND_ENTER[0]]);
    expect(again.character?.restrictions).toBe(8192);
  });
});

describe("session map flow", () => {
  it("session sends GD then GI after GDM", () => {
    const fake = createFakeTransport();
    const session = createSession({
      id: "h1",
      transport: fake,
      lang: EMPTY_LANG,
      clock: createFakeClock(1000),
    });
    session.do({
      type: "login",
      account: "dctest1",
      password: "s3cretPW",
      serverId: 2,
      characterId: 38,
    });
    fake.emitLine("h1", `HC${KEY}`);
    for (const line of [...LOGIN_OK.slice(1), ...TICKET_AND_LIST]) {
      fake.emitLine("h1", line);
    }
    const fx = loadMapFixture(10000);
    for (const line of [
      "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|",
      "GCK|1|Dcuno",
      "AR6bk",
      `GDM|10000|${fx.date}|${fx.keyHex}`,
    ]) {
      fake.emitLine("h1", line);
    }
    expect(fake.linesOf("h1").slice(-3)).toEqual(["GC1", "GD", "GI"]);
    // La respuesta a GD llega y la sesión construye la rejilla.
    fake.emitLine("h1", gdmFull(10000, plainOf(10000)));
    fake.emitLine("h1", "GDK");
    const state = session.getState();
    expect(state.phase).toBe("world");
    expect(selectMapGrid(state)?.cellCount).toBe(479);
    expect(selectCanMoveAllDirections(state)).toBe(true);
    // El GDM completo no vuelve a pedir nada (ni GD ni GI); el GDK añade el `YEQ` (sprint 29).
    expect(fake.linesOf("h1").slice(-4)).toEqual(["GC1", "GD", "GI", "YEQ"]);
  });
});
