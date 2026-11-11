import { describe, expect, it } from "vitest";

import {
  selectWorldMapDungeon,
  selectWorldMapHints,
  selectWorldMapQuests,
} from "../../src/selectors/worldMap";
import type { SessionState } from "../../src/state/types";
import { worldState } from "../helpers";

/** Mapa 100 en el continente (superárea 0), 200 en otra superárea y 2073/2074 en la mazmorra 1. */
const LANG = {
  maps: {
    MA: {
      a: { "0": { n: "Amakna", sua: 0 }, "1": { n: "Incarnam", sua: 3 } },
      sa: { "10": { n: "Pradera", a: 0 }, "11": { n: "Islote", a: 1 } },
      m: {
        "100": { x: 4, y: -18, sa: 10 },
        "200": { x: 0, y: 0, sa: 11 },
        "2073": { x: 2, y: -34, sa: 10, d: 1 },
        "2074": { x: 2, y: -34, sa: 10, d: 1 },
        "9768": { x: 0, y: 0, sa: 10, d: 2 },
      },
    },
  },
  hints: {
    HI: [
      { c: 4, g: 410, m: 100, n: "Zaap" },
      { c: 4, g: 410, m: 200, n: "Zaap de otra superárea" },
      { c: 3, g: 301, m: 999, n: "Sin mapa en el lang" },
    ],
    HIC: {
      "4": { c: "Beige", n: "Varios" },
      "3": { c: "Green", n: "Talleres" },
    },
  },
  dungeons: {
    DU: {
      "1": {
        n: "Mazmorra Jalató",
        m: {
          "2073": { i: 900, n: "Sala 1", x: 0, y: 0, z: 0 },
          "2074": { n: "Sala 2", x: 1, y: 0, z: 0 },
          "2099": { n: "Sótano", x: 0, y: 0, z: 1 },
        },
      },
      "2": {
        n: "Campos",
        m: {
          "9768": { x: 0, y: 0, z: 0 },
          "9769": { x: 10, y: 0, z: 0 },
          "9772": { x: 10, y: 20, z: 0 },
        },
      },
    },
  },
  quests: {
    Q: {
      q: { "3": "No pisar el césped" },
      o: {
        "50": { p: [], t: 3, x: 3, y: -20 },
        "51": { p: [], t: 3, x: 5, y: -17 },
        "52": { p: [], t: 0 },
      },
    },
  },
};

function onMap(mapId: number): SessionState {
  const s = worldState();
  return { ...s, map: { ...(s.map ?? {}), id: mapId } as SessionState["map"] };
}

describe("sprint 52: lugares, plano de mazmorra y misiones del mapa del mundo (T3, H63)", () => {
  it("places come from HI with the coordinates of their map, only superarea 0", () => {
    const { hints, categories } = selectWorldMapHints(LANG);
    expect(hints).toEqual([
      { x: 4, y: -18, gfx: 410, name: "Zaap", category: 4 },
    ]);
    expect(categories).toEqual([
      { id: 3, name: "Talleres", color: "Green" },
      { id: 4, name: "Varios", color: "Beige" },
    ]);
  });

  it("the dungeon plan keeps the rooms of the current floor and marks the current one", () => {
    expect(selectWorldMapDungeon(onMap(100), LANG)).toBeNull();
    expect(selectWorldMapDungeon(onMap(2074), LANG)).toEqual({
      id: 1,
      name: "Mazmorra Jalató",
      rooms: [
        { mapId: 2073, x: 0, y: 0, name: "Sala 1", icon: 900 },
        { mapId: 2074, x: 1, y: 0, name: "Sala 2", icon: null },
      ],
      current: { x: 1, y: 0, name: "Sala 2" },
    });
    // Los Campos van de 10 en 10: se reducen a salas contiguas.
    const fields = selectWorldMapDungeon(onMap(9768), LANG);
    expect(fields?.rooms.map((r) => [r.x, r.y])).toEqual([
      [0, 0],
      [1, 0],
      [1, 2],
    ]);
  });

  it("quest markers are the undone objectives with coordinates of the last QS of each quest", () => {
    const s = worldState();
    const state: SessionState = {
      ...s,
      quests: {
        ...s.quests,
        list: [
          { id: 3, done: false },
          { id: 4, done: true },
        ],
        details: new Map([
          [
            3,
            {
              id: 3,
              currentStep: 1,
              objectives: [
                { id: 50, done: false },
                { id: 51, done: true },
                { id: 52, done: false },
              ],
              previousStep: null,
              nextStep: null,
              dialogId: null,
              dialogParams: "",
            },
          ],
        ]),
      },
    };
    expect(selectWorldMapQuests(state, LANG)).toEqual([
      { x: 3, y: -20, label: "No pisar el césped" },
    ]);
    expect(selectWorldMapQuests(worldState(), LANG)).toEqual([]);
  });
});
