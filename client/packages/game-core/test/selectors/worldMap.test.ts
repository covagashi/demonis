import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import {
  selectWorldMap,
  selectWorldMapView,
  worldMapCellAt,
} from "../../src/selectors/worldMap";
import { worldState } from "../helpers";

/** Lang sintético: dos zonas del continente, una mazmorra y un interior (otra superárea). */
const SMALL: LangData = {
  maps: {
    MA: {
      a: {
        "0": { n: "Amakna", sua: 0 },
        "1": { n: "Astrub", sua: 0 },
        "2": { n: "Mazmorra de prueba", sua: 0 },
        "3": { n: "Incarnam", sua: 3 },
        // Frigost: nombre de área "null" en el lang real.
        "48": { n: "null", sua: 0 },
      },
      sa: {
        "10": { n: "Pradera", a: 0 },
        "11": { n: "Ciudad", a: 1 },
        "12": { n: "Sala", a: 2 },
        "13": { n: "Templo", a: 3 },
        "800": { n: "La Bourgade", a: 48 },
      },
      m: {
        "100": { x: 0, y: 0, sa: 10 },
        "101": { x: 1, y: 0, sa: 10 },
        "102": { x: 1, y: 0, sa: 11 },
        "103": { x: 1, y: 0, sa: 10 },
        "104": { x: 2, y: 0, sa: 11 },
        "105": { x: 5, y: 5, sa: 12 },
        "106": { x: 6, y: 6, sa: 13 },
        "107": { x: 900, y: 0, sa: 10 },
        "20605": { x: -78, y: -41, sa: 800 },
      },
    },
  },
};

describe("selectWorldMap", () => {
  it("keeps outdoor cells of the continent and drops dungeons and other superareas", () => {
    const model = selectWorldMap(SMALL);
    expect(model.cells).toHaveLength(3);
    expect(worldMapCellAt(model, 5, 5)).toBeUndefined();
    expect(worldMapCellAt(model, 6, 6)).toBeUndefined();
    expect(worldMapCellAt(model, 900, 0)).toBeUndefined();
    expect([model.minX, model.maxX, model.minY, model.maxY]).toEqual([
      0, 2, 0, 0,
    ]);
  });

  it("picks the most frequent subarea per cell and computes zone centers", () => {
    const model = selectWorldMap(SMALL);
    expect(worldMapCellAt(model, 1, 0)?.subarea).toBe(10);
    const amakna = model.zones.get(0);
    expect(amakna).toMatchObject({ name: "Amakna", count: 2 });
    expect(amakna?.cx).toBe(0.5);
    expect(model.subareas.get(11)).toEqual({ name: "Ciudad", area: 1 });
  });

  it("is memoized per lang and empty without maps", () => {
    expect(selectWorldMap(SMALL)).toBe(selectWorldMap(SMALL));
    expect(selectWorldMap({}).cells).toHaveLength(0);
  });

  it("selectWorldMapView locates the player and has no quests yet", () => {
    const base = worldState();
    const state = { ...base, map: base.map && { ...base.map, id: 104 } };
    const view = selectWorldMapView(state, SMALL);
    expect(view.me).toEqual({
      mapId: 104,
      x: 2,
      y: 0,
      name: "Astrub (Ciudad)",
    });
    expect(view.quests).toEqual([]);
    expect(selectWorldMapView({ ...state, map: null }, SMALL).me).toBeNull();
  });

  it("selectWorldMapView turns the IH highlights into flags", () => {
    const state = {
      ...worldState(),
      highlights: [
        { kind: "phoenix", x: 2, y: -12 },
        { kind: "group", x: 5, y: -3, label: "Aeren" },
      ] as const,
    };
    expect(selectWorldMapView(state, SMALL).flags).toEqual([
      { kind: "phoenix", x: 2, y: -12, label: null },
      { kind: "group", x: 5, y: -3, label: "5,-3 (Aeren)" },
    ]);
    expect(selectWorldMapView(worldState(), SMALL).flags).toEqual([]);
  });

  it("selectWorldMapView omits an area named null (Frigost)", () => {
    const base = worldState();
    const state = { ...base, map: base.map && { ...base.map, id: 20605 } };
    expect(selectWorldMapView(state, SMALL).me?.name).toBe("La Bourgade");
  });
});

const REAL = resolve(import.meta.dirname, "../../../../assets-out/lang/es");

const HAS_REAL = existsSync(resolve(REAL, "maps.json"));

// Vitest ejecuta el cuerpo de un describe saltado: sin el fichero no se lee.
describe.skipIf(!HAS_REAL)("selectWorldMap with the real es lang", () => {
  const lang = (
    HAS_REAL ? JSON.parse(readFileSync(resolve(REAL, "maps.json"), "utf8")) : {}
  ) as Record<string, unknown>;
  const model = selectWorldMap({ maps: lang });

  it("contains Astrub at 4,-19 and the known zones", () => {
    const cell = worldMapCellAt(model, 4, -19);
    expect(cell).toBeDefined();
    const sub = model.subareas.get(cell?.subarea ?? -1);
    expect(sub?.name).toBe("Ciudad de Astrub");
    expect(model.zones.get(cell?.area ?? -1)?.name).toBe("Astrub");
    const names = [...model.zones.values()].map((z) => z.name);
    expect(names).toEqual(
      expect.arrayContaining(["Amakna", "Llanura de Cania", "Pandala Agua"]),
    );
    expect(names.some((n) => /Mazmorra|Cueva/u.test(n))).toBe(false);
  });

  it("has a few thousand cells inside the bounds", () => {
    expect(model.cells.length).toBeGreaterThan(1500);
    expect(model.cells.length).toBeLessThan(9000);
    expect(model.minX).toBeGreaterThanOrEqual(-40);
    expect(model.maxY).toBeLessThanOrEqual(50);
  });
});
