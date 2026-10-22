/**
 * Formaciones de seguimiento (sprint 20, T7). Diseño en `docs/heroes-formations.md`. Las celdas
 * esperadas salen de las listas de desplazamientos lógicos del documento (`id = ancla + dx*w +
 * dy*(w-1)`) y de las rejillas de los mapas reales impresas con `cellToXY`.
 */

import { describe, expect, it } from "vitest";

import { formationTarget } from "../../src/heroes/formation";
import type { FollowFormation, FormationInput } from "../../src/heroes/types";
import {
  type CellData,
  cellToXY,
  decodeCell,
  distance,
  type PathMap,
} from "../../src/rules";
import { cellsOf } from "../rules/mapFixtures";

/** Celda plana, activa y con `movement 4` (la base de los mapas sintéticos del sprint 11). */
const BASE_CELL = decodeCell("HhGaeaaaaa");

/** `makeTestMap` del sprint 11 (`test/rules/pathfinding.test.ts`): `w x h`, todo `movement 4`. */
function makeTestMap(
  w: number,
  h: number,
  overrides: Readonly<Record<number, Partial<CellData>>> = {},
): PathMap {
  const count = w * h + (w - 1) * (h - 1);
  const cells: CellData[] = [];
  for (let i = 0; i < count; i++) cells.push({ ...BASE_CELL, ...overrides[i] });
  return { width: w, cellCount: count, cells };
}

function realMap(id: number): PathMap {
  return { width: 15, cellCount: 479, cells: cellsOf(id) };
}

const WALL: Partial<CellData> = { movement: 0, serverWalkable: false };

/** Ancla sintética: centro lógico `(15, 0)` del mapa 15x17. */
const CENTER = 225;

function input(
  map: PathMap,
  over: Partial<FormationInput> & { anchor: number; start: number },
): FormationInput {
  return {
    map,
    formation: "compact",
    lastStepDir: null,
    reserved: new Set(),
    occupied: new Set(),
    exit: false,
    canMoveAllDirections: true,
    ...over,
  };
}

/** Asigna `n` seguidores uno detrás de otro, cada uno reservando su celda (como hará T8). */
function assignAll(base: FormationInput, n: number): (number | null)[] {
  const reserved = new Set(base.reserved);
  const out: (number | null)[] = [];
  for (let i = 0; i < n; i++) {
    const cell = formationTarget({ ...base, reserved });
    out.push(cell);
    if (cell !== null) reserved.add(cell);
  }
  return out;
}

describe("formationTarget", () => {
  it("formationTarget: exit returns anchor", () => {
    const m4 = realMap(4);
    const m10000 = realMap(10000);
    const rows: { name: string; inp: FormationInput; want: number }[] = [
      {
        name: "map 4 trigger 436, reserved and occupied",
        inp: input(m4, {
          anchor: 436,
          start: 400,
          exit: true,
          reserved: new Set([436]),
          occupied: new Set([436]),
        }),
        want: 436,
      },
      {
        name: "map 10000 trigger 24, line",
        inp: input(m10000, {
          anchor: 24,
          start: 225,
          exit: true,
          formation: "line",
          lastStepDir: 5,
        }),
        want: 24,
      },
      {
        name: "synthetic, unreachable anchor",
        inp: input(
          makeTestMap(15, 17, { [CENTER]: { ...WALL, isTrigger: true } }),
          { anchor: CENTER, start: 0, exit: true, formation: "circle" },
        ),
        want: CENTER,
      },
    ];
    for (const r of rows) expect(formationTarget(r.inp), r.name).toBe(r.want);
  });

  it("formationTarget: compact table map 10000", () => {
    const m = realMap(10000);
    // Ancla 168 = (14,-3). Compacta: 183 (1,0), 182 (0,1), 153 (-1,0) muro, 154 (0,-1),
    // 197 (1,1), 139 (-1,-1) muro, 169 (1,-1), 167 (-1,1), 198 (2,0), 196 (0,2), 138 (-2,0),
    // 140 (0,-2). El 11.º ya no cabe en la lista: anchura a Manhattan 3, id menor = 123 (-3,0).
    const want = [183, 182, 154, 197, 169, 167, 198, 196, 138, 140, 123];
    for (const diagonals of [true, false]) {
      const base = input(m, {
        anchor: 168,
        start: 225,
        canMoveAllDirections: diagonals,
      });
      expect(assignAll(base, want.length), `diagonals=${diagonals}`).toEqual(
        want,
      );
    }
    const rows: {
      name: string;
      reserved: number[];
      occupied: number[];
      start: number;
      want: number;
    }[] = [
      { name: "free", reserved: [], occupied: [], start: 225, want: 183 },
      {
        name: "follower already on its slot",
        reserved: [],
        occupied: [],
        start: 183,
        want: 183,
      },
      {
        name: "first two reserved",
        reserved: [183, 182],
        occupied: [],
        start: 225,
        want: 154,
      },
      {
        name: "occupied diagonal",
        reserved: [183, 182, 154],
        occupied: [197],
        start: 225,
        want: 169,
      },
      // Ancla 187 = (19,-7): su (1,0) es la salida 202.
      {
        name: "trigger 202 skipped",
        reserved: [],
        occupied: [],
        start: 225,
        want: 201,
      },
    ];
    for (const r of rows) {
      const anchor = r.name.startsWith("trigger") ? 187 : 168;
      expect(
        formationTarget(
          input(m, {
            anchor,
            start: r.start,
            reserved: new Set(r.reserved),
            occupied: new Set(r.occupied),
          }),
        ),
        r.name,
      ).toBe(r.want);
    }
  });

  it("formationTarget: line goes behind last step", () => {
    const flat = makeTestMap(15, 17);
    const rows: { name: string; dir: number | null; want: number[] }[] = [
      // Sin paso: b = (-1,0) = -15.
      { name: "no step", dir: null, want: [210, 195, 180, 165] },
      // Dir 1 (+w) = (1,0): detrás (-1,0).
      { name: "dir 1", dir: 1, want: [210, 195, 180, 165] },
      // Dir 5 (-w) = (-1,0): detrás (1,0) = +15.
      { name: "dir 5", dir: 5, want: [240, 255, 270, 285] },
      // Dir 3 (+(w-1)) = (0,1): detrás (0,-1) = -14.
      { name: "dir 3", dir: 3, want: [211, 197, 183, 169] },
      // Dir 2 (+(2w-1)) = (1,1): detrás (-1,-1) = -29.
      { name: "dir 2", dir: 2, want: [196, 167, 138, 109] },
      // Dir 4 (-1) = (-1,1): detrás (1,-1) = +1.
      { name: "dir 4", dir: 4, want: [226, 227, 228, 229] },
    ];
    for (const r of rows) {
      const base = input(flat, {
        anchor: CENTER,
        start: 0,
        formation: "line",
        lastStepDir: r.dir,
      });
      expect(assignAll(base, 4), r.name).toEqual(r.want);
    }
    // Mapa 10000, ancla 168 = (14,-3), el maestro andaba hacia -x (dir 5): detrás +x. 243, 258
    // y 273 son muro; 288 sigue en la línea y el sexto cae en la anchura (Manhattan 1, id menor
    // libre: 154).
    const real = input(realMap(10000), {
      anchor: 168,
      start: 225,
      formation: "line",
      lastStepDir: 5,
    });
    expect(assignAll(real, 6)).toEqual([183, 198, 213, 228, 288, 154]);
  });

  it("formationTarget: skips reserved and occupied", () => {
    const flat = makeTestMap(15, 17);
    const rows: {
      name: string;
      map: PathMap;
      anchor: number;
      start: number;
      reserved: number[];
      occupied: number[];
      want: number;
    }[] = [
      {
        name: "reserved and occupied slots",
        map: flat,
        anchor: CENTER,
        start: 0,
        reserved: [240],
        occupied: [239],
        want: 210,
      },
      {
        // 240 solo se alcanza por el ancla (ocupada por el maestro); el resto de sus vecinas son
        // muro `movement 0`. `findPath` devolvería un tramo parcial tras el muro: no vale.
        name: "occupied cell closes the only way in",
        map: makeTestMap(15, 17, {
          241: WALL,
          255: WALL,
          269: WALL,
          254: WALL,
          239: WALL,
          211: WALL,
          226: WALL,
        }),
        anchor: CENTER,
        start: 195,
        reserved: [],
        occupied: [CENTER],
        want: 210,
      },
      {
        // Ancla 0 = (0,0) en el borde: 14 está dentro del mapa pero es (14,-14), no (0,1).
        name: "anchor on border uses logical neighbours",
        map: flat,
        anchor: 0,
        start: CENTER,
        reserved: [15],
        occupied: [],
        want: 29,
      },
    ];
    for (const r of rows) {
      expect(
        formationTarget(
          input(r.map, {
            anchor: r.anchor,
            start: r.start,
            reserved: new Set(r.reserved),
            occupied: new Set(r.occupied),
          }),
        ),
        r.name,
      ).toBe(r.want);
    }
  });

  it("formationTarget: skips trigger and movement 1", () => {
    const rows: {
      name: string;
      over: Partial<CellData>;
      want: number;
    }[] = [
      { name: "trigger", over: { isTrigger: true }, want: 239 },
      { name: "movement 1", over: { movement: 1 }, want: 239 },
      { name: "movement 0", over: WALL, want: 239 },
      { name: "inactive", over: { active: 0 }, want: 239 },
      {
        name: "not server walkable",
        over: { serverWalkable: false },
        want: 239,
      },
      {
        name: "unwalkable object",
        over: { isUnwalkableObject: true },
        want: 239,
      },
      {
        name: "modern roleplay not walkable",
        over: { modernRoleplayWalkable: false },
        want: 239,
      },
      // Salto de nivel: 240 a nivel 9 no se alcanza desde vecinas a nivel 7.
      { name: "level jump", over: { groundLevel: 9 }, want: 239 },
      { name: "level 8 is fine", over: { groundLevel: 8 }, want: 240 },
      { name: "movement 2 is fine", over: { movement: 2 }, want: 240 },
    ];
    for (const r of rows) {
      const m = makeTestMap(15, 17, { 240: r.over });
      expect(
        formationTarget(input(m, { anchor: CENTER, start: 0 })),
        r.name,
      ).toBe(r.want);
    }
    // Mapa 4, ancla 165 = (11,0): 150 (-1,0) muro, 151 (0,-1) movement 1, 164 movement 1.
    const m4 = realMap(4);
    expect(
      formationTarget(
        input(m4, { anchor: 165, start: 300, reserved: new Set([180, 179]) }),
      ),
    ).toBe(194);
    // Mapa 4, ancla 422 (nivel 8): 437 inactiva, 436 salida, 407 (nivel 8) vale.
    expect(formationTarget(input(m4, { anchor: 422, start: 300 }))).toBe(407);
  });

  it("formationTarget: falls back to nearest bfs", () => {
    const flat = makeTestMap(15, 17);
    const compact = [
      240, 239, 210, 211, 254, 196, 226, 224, 255, 253, 195, 197,
    ];
    const rows: { name: string; extra: number[]; want: number }[] = [
      // Manhattan 3 desde (15,0), por id: 180 (-3,0), 181, 182, 183, 209, 212, ...
      { name: "first at distance 3", extra: [], want: 180 },
      { name: "next by id", extra: [180], want: 181 },
      { name: "skips more", extra: [180, 181, 182, 183], want: 209 },
    ];
    for (const r of rows) {
      const got = formationTarget(
        input(flat, {
          anchor: CENTER,
          start: 0,
          reserved: new Set([...compact, ...r.extra]),
        }),
      );
      expect(got, r.name).toBe(r.want);
      if (got !== null) expect(distance(CENTER, got, 15)).toBe(3);
    }
    // Todas las de la lista y las de Manhattan 3 a 5 tomadas: la primera de Manhattan 6.
    const near: number[] = [];
    for (let c = 0; c < flat.cellCount; c++) {
      const d = distance(CENTER, c, 15);
      if (d >= 1 && d <= 5) near.push(c);
    }
    const far = formationTarget(
      input(flat, { anchor: CENTER, start: 0, reserved: new Set(near) }),
    );
    expect(far).not.toBeNull();
    expect(distance(CENTER, far as number, 15)).toBe(6);
    const ring6 = [];
    for (let c = 0; c < flat.cellCount; c++) {
      if (distance(CENTER, c, 15) === 6) ring6.push(c);
    }
    expect(far).toBe(Math.min(...ring6));
  });

  it("formationTarget: null when nothing fits", () => {
    const flat = makeTestMap(15, 17);
    const upTo6: number[] = [];
    for (let c = 0; c < flat.cellCount; c++) {
      const d = distance(CENTER, c, 15);
      if (d >= 1 && d <= 6) upTo6.push(c);
    }
    // Seguidor encerrado: sus 8 vecinas ocupadas.
    const start = 400;
    const ring = [1, 15, 29, 14, -1, -15, -29, -14].map((d) => start + d);
    const rows: { name: string; inp: FormationInput }[] = [
      {
        name: "everything up to Manhattan 6 reserved",
        inp: input(flat, {
          anchor: CENTER,
          start: 0,
          reserved: new Set(upTo6),
        }),
      },
      {
        name: "follower walled in by occupied cells",
        inp: input(flat, {
          anchor: CENTER,
          start,
          occupied: new Set(ring),
        }),
      },
      {
        name: "tiny map all reserved",
        inp: input(makeTestMap(2, 2), {
          anchor: 2,
          start: 2,
          reserved: new Set([0, 1, 3, 4]),
        }),
      },
      {
        name: "anchor outside the map",
        inp: input(flat, { anchor: 9999, start: 0 }),
      },
      {
        name: "start outside the map",
        inp: input(flat, { anchor: CENTER, start: -1 }),
      },
    ];
    for (const r of rows) expect(formationTarget(r.inp), r.name).toBeNull();
  });

  it("formationTarget: deterministic for same input", () => {
    const m = realMap(10000);
    const formations: FollowFormation[] = [
      "compact",
      "circle",
      "spread",
      "line",
      "cross",
    ];
    for (const formation of formations) {
      const a = input(m, {
        anchor: 168,
        start: 225,
        formation,
        lastStepDir: 1,
        reserved: new Set([183, 197, 140]),
        occupied: new Set([182, 198]),
      });
      // Mismos conjuntos en otro orden de inserción.
      const b = {
        ...a,
        reserved: new Set([140, 197, 183]),
        occupied: new Set([198, 182]),
      };
      const first = assignAll(a, 8);
      expect(assignAll(a, 8), formation).toEqual(first);
      expect(assignAll(b, 8), formation).toEqual(first);
      expect(
        first.every((c) => c !== null),
        formation,
      ).toBe(true);
      expect(new Set(first).size, formation).toBe(first.length);
    }
  });

  it("formationTarget: offsets per formation on empty map", () => {
    const flat = makeTestMap(15, 17);
    const rows: { formation: FollowFormation; want: number[] }[] = [
      {
        formation: "compact",
        want: [240, 239, 210, 211, 254, 196, 226, 224, 255, 253, 195, 197],
      },
      {
        formation: "cross",
        want: [240, 239, 210, 211, 255, 253, 195, 197, 270, 267, 180, 183],
      },
      {
        formation: "circle",
        want: [
          196, 197, 226, 255, 254, 253, 224, 195, 182, 183, 212, 241, 270, 269,
          268, 267, 238, 209, 180, 181,
        ],
      },
      {
        formation: "spread",
        want: [
          255, 253, 195, 197, 283, 167, 227, 223, 285, 281, 165, 169, 341, 109,
          229, 221,
        ],
      },
      {
        formation: "line",
        want: [210, 195, 180, 165, 150, 135, 120, 105],
      },
    ];
    for (const r of rows) {
      const base = input(flat, {
        anchor: CENTER,
        start: 0,
        formation: r.formation,
      });
      expect(assignAll(base, r.want.length), r.formation).toEqual(r.want);
    }
    // Comprobación cruzada de las coordenadas de la tabla del documento.
    expect(cellToXY(CENTER, 15)).toEqual({ x: 15, y: 0 });
  });
});
