/**
 * Terreno moderno de la 1.8.102 (sprint 17 T3b). En los mapas 15x21 que admite
 * `ModernTerrainCells.admits` (`02-game/src/area/map/ModernTerrainCells.java:13-16`: ancho 15,
 * alto 21, `REVISION[id] == fecha del mapa` y datos para el id), el constructor de `GameCase`
 * (`area/map/GameCase.java:91-96`) sustituye, celda a celda (ids 0..594):
 *  - la altura por `terrain.floor * 27f / 860f` (aritmética `float`: `Math.fround`), que solo usa
 *    la línea de visión (`PathFinding.java:2563-2666`);
 *  - la caminabilidad: en la copia de pelea (`GameMap.getMapCopy`, `GameMap.java:880-901`)
 *    `walkable = terrain.fight` y `isWalkable(..., inFight=true, ...)` devuelve `terrain.fight`
 *    (`GameCase.java:117-119`); fuera de pelea `walkable = terrain.roleplay`.
 *
 * Los datos van en `modernTerrainData.ts`, generado desde `ModernTerrainData.java` por
 * `tools/rules-ref/src/gen-terrain.ts`. Se aplican al decodificar el `GDM` completo
 * (`buildMapState`), con la misma condición que `admits`, incluida la fecha (revisión).
 */

import { HASH } from "./constants";
import type { CellData } from "./mapdata";
import {
  MODERN_TERRAIN_MAPS,
  MODERN_TERRAIN_REVISIONS,
} from "./modernTerrainData";

export const MODERN_TERRAIN_WIDTH = 15;
export const MODERN_TERRAIN_HEIGHT = 21;
/** Celdas por mapa (`ModernTerrainCells.cell`: `id < 595`). */
export const MODERN_TERRAIN_CELLS = 595;

export interface ModernTerrainMap {
  id: number;
  revision: string;
  /** `terrain.floor` por celda. */
  floors: readonly number[];
  /** Bit 1: caminable fuera de pelea; bit 2: caminable en pelea. */
  flags: readonly number[];
}

const HASH_INDEX: ReadonlyMap<string, number> = new Map(
  [...HASH].map((ch, i) => [ch, i] as const),
);

let index: Map<number, string> | null = null;
const decoded = new Map<number, ModernTerrainMap>();

function lineFor(mapId: number): string | undefined {
  if (index === null) {
    index = new Map();
    for (const line of MODERN_TERRAIN_MAPS) {
      index.set(Number(line.slice(0, line.indexOf(" "))), line);
    }
  }
  return index.get(mapId);
}

function hashAt(s: string, i: number): number {
  const v = HASH_INDEX.get(s.charAt(i));
  if (v === undefined) throw new Error(`modernTerrainData: carácter en ${i}`);
  return v;
}

/** Decodifica una línea de `MODERN_TERRAIN_MAPS` (formato de `tools/rules-ref/src/terrain.ts`). */
function decodeLine(line: string): ModernTerrainMap {
  const [idText, revText, flagText = "", floorText = ""] = line.split(" ");
  const flags: number[] = [];
  for (let i = 0; i < flagText.length; i++) {
    const v = hashAt(flagText, i);
    for (let n = (v & 15) + 1; n > 0; n--) flags.push(v >> 4);
  }
  const floors: number[] = [];
  if (floorText === "") {
    for (let i = 0; i < MODERN_TERRAIN_CELLS; i++) floors.push(0);
  } else {
    for (let i = 0; i + 3 <= floorText.length; i += 3) {
      const v = hashAt(floorText, i) * 64 + hashAt(floorText, i + 1) - 1024;
      for (let n = hashAt(floorText, i + 2) + 1; n > 0; n--) floors.push(v);
    }
  }
  if (flags.length !== MODERN_TERRAIN_CELLS) {
    throw new Error(
      `modernTerrainData: mapa ${idText} con ${flags.length} flags`,
    );
  }
  if (floors.length !== MODERN_TERRAIN_CELLS) {
    throw new Error(
      `modernTerrainData: mapa ${idText} con ${floors.length} suelos`,
    );
  }
  const revision = MODERN_TERRAIN_REVISIONS[Number(revText)];
  if (revision === undefined) {
    throw new Error(`modernTerrainData: revisión ${revText}`);
  }
  return { id: Number(idText), revision, floors, flags };
}

/** Datos del mapa tal cual están en el catálogo, sin mirar la fecha. */
export function modernTerrainEntry(mapId: number): ModernTerrainMap | null {
  const hit = decoded.get(mapId);
  if (hit !== undefined) return hit;
  const line = lineFor(mapId);
  if (line === undefined) return null;
  const entry = decodeLine(line);
  decoded.set(mapId, entry);
  return entry;
}

/** Ids del catálogo, en orden. */
export function modernTerrainIds(): number[] {
  return MODERN_TERRAIN_MAPS.map((l) => Number(l.slice(0, l.indexOf(" "))));
}

export interface ModernTerrainHeader {
  mapId: number;
  /** Fecha del `GDM` (`maps.date`), la que compara `admits` con `REVISION`. */
  date: string;
  width: number;
  height: number;
}

/** `ModernTerrainCells.admits` (`ModernTerrainCells.java:13-16`): los datos o `null`. */
export function admitModernTerrain(
  h: ModernTerrainHeader,
): ModernTerrainMap | null {
  if (h.width !== MODERN_TERRAIN_WIDTH || h.height !== MODERN_TERRAIN_HEIGHT) {
    return null;
  }
  const entry = modernTerrainEntry(h.mapId);
  return entry !== null && entry.revision === h.date ? entry : null;
}

/** `terrain.floor * 27f / 860f` en `float` (`GameCase.java:95`). */
export function modernFloorHeight(floor: number): number {
  return Math.fround(Math.fround(floor * 27) / 860);
}

/**
 * Celdas con el terreno moderno aplicado si el mapa lo admite; si no, el mismo array. Solo cambian
 * `modernHeight`, `modernFightWalkable` y `modernRoleplayWalkable` de las celdas 0..594; `height`
 * y `movement` (los del Flash: dibujo, A* fuera de pelea) no se tocan.
 */
export function applyModernTerrain(
  cells: CellData[],
  h: ModernTerrainHeader,
): CellData[] {
  const terrain = admitModernTerrain(h);
  if (terrain === null) return cells;
  return cells.map((c, id) => {
    if (id >= MODERN_TERRAIN_CELLS) return c;
    const flags = terrain.flags[id] as number;
    return {
      ...c,
      modernHeight: modernFloorHeight(terrain.floors[id] as number),
      modernFightWalkable: (flags & 2) !== 0,
      modernRoleplayWalkable: (flags & 1) !== 0,
    };
  });
}
