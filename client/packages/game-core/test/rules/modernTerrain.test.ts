import { describe, expect, it } from "vitest";

import {
  admitModernTerrain,
  checkSpellCast,
  decodeMapData,
  fightMovement,
  findPath,
  modernFloorHeight,
  modernTerrainEntry,
  modernTerrainIds,
  type PathMap,
  reachableCells,
  type SpellGradeData,
  serverHeight,
} from "../../src/rules";
import { cellsOf, loadMapFixture, plainOf } from "./mapFixtures";

const digestRaw = import.meta.glob(
  "../../../../fixtures/rules/terrain-digest.json",
  { query: "?raw", import: "default", eager: true },
);
const terrainRaw = import.meta.glob(
  "../../../../fixtures/rules/terrain-31408.json",
  { query: "?raw", import: "default", eager: true },
);

function only(raw: Record<string, unknown>, name: string): string {
  const v = Object.values(raw)[0];
  if (v === undefined) throw new Error(`falta fixtures/rules/${name}`);
  return String(v);
}

/** `Arrays.hashCode(int[])` de Java sobre `suelo, flags, ...` (como `RulesRef` orden `D`). */
function javaHash(floors: readonly number[], flags: readonly number[]): number {
  let h = 1;
  for (let i = 0; i < floors.length; i++) {
    h = (Math.imul(31, h) + (floors[i] as number)) | 0;
    h = (Math.imul(31, h) + (flags[i] as number)) | 0;
  }
  return h;
}

function map31408(): PathMap {
  return { width: 15, cellCount: 595, cells: cellsOf(31408) };
}

describe("modernTerrain", () => {
  it("modernTerrain: catalog matches ModernTerrainData.java", () => {
    // Digest calculado por el Java compilado (`tools/rules-ref`, orden `D`) de los 1.685 mapas.
    const ref = JSON.parse(only(digestRaw, "terrain-digest.json")) as {
      maps: [number, string, number][];
    };
    expect(ref.maps).toHaveLength(1685);
    expect(modernTerrainIds()).toEqual(ref.maps.map((m) => m[0]));
    for (const [id, revision, hash] of ref.maps) {
      const e = modernTerrainEntry(id);
      expect(e).not.toBeNull();
      expect({
        id,
        revision: e?.revision,
        hash: javaHash(e?.floors ?? [], e?.flags ?? []),
      }).toEqual({
        id,
        revision,
        hash,
      });
    }
  });

  it("modernTerrain: heights and fight walkability of map 31408", () => {
    // `GameCase.height` (Float) y `modernFightWalkable` de la copia de pelea, del Java compilado.
    const ref = JSON.parse(only(terrainRaw, "terrain-31408.json")) as {
      modernTerrain: boolean;
      heights: number[];
      fightWalkable: string;
    };
    expect(ref.modernTerrain).toBe(true);
    const cells = cellsOf(31408);
    expect(cells.map(serverHeight)).toEqual(ref.heights);
    expect(
      cells
        .map((c) =>
          c.modernFightWalkable === null
            ? "-"
            : c.modernFightWalkable
              ? "1"
              : "0",
        )
        .join(""),
    ).toBe(ref.fightWalkable);
    expect(modernFloorHeight(40)).toBe(1.2558139562606812);
  });

  it("modernTerrain: admits needs 15x21 and the catalog revision", () => {
    const fx = loadMapFixture(31408);
    const h = { mapId: 31408, date: fx.date, width: 15, height: 21 };
    expect(admitModernTerrain(h)).not.toBeNull();
    expect(admitModernTerrain({ ...h, date: "0706131721" })).toBeNull();
    expect(admitModernTerrain({ ...h, height: 17 })).toBeNull();
    expect(admitModernTerrain({ ...h, mapId: 10000 })).toBeNull();
    // Mapas clásicos: sin terreno moderno, la altura de LdV es la del Flash.
    for (const c of cellsOf(10000)) {
      expect(c.modernHeight).toBeNull();
      expect(serverHeight(c)).toBe(c.height);
      expect(fightMovement(c)).toBe(c.movement);
    }
  });

  it("modernTerrain: fight rules use terrain.fight", () => {
    const m = map31408();
    // 164 es caminable en el mapData (movement >= 2) pero no en el terreno moderno de pelea.
    const c164 = m.cells[164];
    expect(c164?.movement).toBeGreaterThanOrEqual(2);
    expect(c164?.modernFightWalkable).toBe(false);
    expect(fightMovement(c164 as NonNullable<typeof c164>)).toBe(0);
    // Pelea: no se alcanza ni se pisa; fuera de pelea el A* sigue el mapData del Flash.
    expect(reachableCells(m, 179, 3, new Set()).has(164)).toBe(false);
    // Como un `movement 0` del Flash: el paso 7 del A* corta en la celda y el camino queda vacío.
    expect(
      findPath(m, 179, 164, { fight: true, diagonals: false, maxSteps: 3 }),
    ).toEqual([]);
    expect(
      findPath(m, 179, 164, { fight: false, diagonals: false, maxSteps: 3 }),
    ).toEqual([164]);
    const legacy: PathMap = {
      width: 15,
      cellCount: 595,
      cells: decodeMapData(plainOf(31408)),
    };
    expect(reachableCells(legacy, 179, 3, new Set()).has(164)).toBe(true);
    expect(findPath(m, 179, 164, { fight: false, diagonals: false })).toEqual(
      findPath(legacy, 179, 164, { fight: false, diagonals: false }),
    );
    // `walkable` (regla del Flash) con la caminabilidad de pelea.
    const grade: SpellGradeData = {
      ap: 1,
      poMin: 0,
      poMax: 10,
      lineOnly: false,
      diagonal: false,
      needLos: false,
      freeCell: false,
      poModifiable: false,
      perTurn: 0,
      perTarget: 0,
      interval: 0,
      zones: [],
      requiredStates: [],
      forbiddenStates: [],
      minLevel: 0,
    };
    const input = {
      map: m,
      spellId: 1,
      grade,
      isMyTurn: true,
      casterCell: 179,
      cell: 164,
      ap: 6,
      poBonus: 0,
      occupied: new Set([179]),
      targetFighterId: null,
      states: new Set<number>(),
      casts: null,
    };
    expect(checkSpellCast(input)).toEqual({ ok: false, reason: "walkable" });
    expect(checkSpellCast({ ...input, map: legacy })).toEqual({ ok: true });
  });
});
