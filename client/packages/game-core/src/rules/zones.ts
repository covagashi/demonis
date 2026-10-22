/**
 * Zonas de efecto del servidor (sprint 17 T3, F7). Implementa `getCellListFromAreaString`
 * (`02-game/src/common/PathFinding.java:2059-2183`) para las formas `P C X L T D O`, con
 * `drawCircleBorder` (:138-213), `isValidCoordinate` (:126-137), `getDirBetweenTwoCase`
 * (:2004-2020), `casesByLines` (:2034-2056) y `casesByDistances` (:2257-2275).
 *
 * `X`, `O` y `L` calculan los ids con sumas, sin filtro de borde: pueden saltar al otro lado del
 * mapa (no se usa `neighbor` de grid.ts, que filtra). Solo se omiten los ids fuera de
 * `[0, cellCount)`. `A`, `R`, `T` sin alinear y las formas desconocidas no son predecibles.
 */

import { HASH } from "./constants";
import { cellToXY, xyToCell } from "./grid";
import { cellCountFor } from "./mapdata";

export type ZoneReason = "A" | "R" | "T-unaligned" | "unknown";

export interface ZoneInfo {
  cells: number[];
  exact: boolean;
  reason?: ZoneReason;
}

interface FightDir {
  delta: number;
  vx: number;
  vy: number;
}

/** Direcciones de pelea `b d f h`: delta de id y vector en coordenadas lógicas. */
function fightDirs(w: number): FightDir[] {
  return [
    { delta: w, vx: 1, vy: 0 },
    { delta: w - 1, vx: 0, vy: 1 },
    { delta: -w, vx: -1, vy: 0 },
    { delta: -(w - 1), vx: 0, vy: -1 },
  ];
}

/** `isValidCoordinate` (:126-137). */
export function isValidCoordinate(
  x: number,
  y: number,
  mapWidth: number,
  mapHeight: number,
): boolean {
  const diff = Math.abs(mapHeight - mapWidth);
  const maxRange = mapHeight + mapWidth;
  if (
    x + y >= 0 &&
    x + Math.abs(y) <= maxRange &&
    y <= x &&
    y > -mapWidth &&
    y < mapHeight
  ) {
    return !(y <= 0 && x + Math.abs(y) > maxRange - diff * 2);
  }
  return false;
}

/** Índice (0..3 en `b d f h`) de la dirección lanzador a centro, o `null` (hasta 65 pasos). */
function alignedDir(
  origin: number,
  center: number,
  dirs: FightDir[],
): number | null {
  for (let i = 0; i < dirs.length; i++) {
    const step = (dirs[i] as FightDir).delta;
    let cell = origin;
    for (let n = 0; n <= 64; n++) {
      cell += step;
      if (cell === center) return i;
    }
  }
  return null;
}

export function zoneInfo(
  zone: string,
  center: number,
  origin: number,
  mapWidth: number,
  mapHeight = 17,
  cellCount = cellCountFor(mapWidth, mapHeight),
): ZoneInfo {
  const w = mapWidth;
  const shape = zone.charAt(0);
  const size = zone.length === 2 ? HASH.indexOf(zone.charAt(1)) : -1;
  const only = (reason: ZoneReason): ZoneInfo => ({
    cells: [center],
    exact: false,
    reason,
  });
  if (shape === "A") return only("A");
  if (shape === "R") return only("R");
  if (size < 0 || !"PCXLTDO".includes(shape) || shape === "") {
    return only("unknown");
  }
  if (center < 0 || center >= cellCount) return { cells: [], exact: true };

  const out = new Set<number>();
  const add = (id: number): void => {
    if (id >= 0 && id < cellCount) out.add(id);
  };
  const addXY = (x: number, y: number): void => add(xyToCell(x, y, w));
  const c = cellToXY(center, w);
  const dirs = fightDirs(w);

  /** `drawCircleBorder(r)`: cuatro tramos de `r` pasos desde `(x-r, y)`. */
  const circleBorder = (r: number): void => {
    if (r === 0) {
      add(center);
      return;
    }
    if (r >= mapHeight + w) return;
    let x = c.x - r;
    let y = c.y;
    for (const [dx, dy] of [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      for (let i = 0; i < r; i++) {
        x += dx;
        y += dy;
        if (isValidCoordinate(x, y, w, mapHeight)) addXY(x, y);
      }
    }
  };

  switch (shape) {
    case "P":
      add(center);
      break;
    case "C":
      for (let r = 0; r <= size; r++) circleBorder(r);
      break;
    case "D":
      for (let r = size % 2 === 0 ? 0 : 1; r < size; r += 2) circleBorder(r);
      break;
    case "X":
      add(center);
      for (const d of dirs) {
        for (let n = 1; n <= size; n++) add(center + d.delta * n);
      }
      break;
    case "O":
      add(center);
      for (let x2 = 0; x2 <= size; x2++) {
        const y2 = size - x2;
        for (const [sx, sy] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const) {
          addXY(c.x + sx * x2, c.y + sy * y2);
        }
      }
      break;
    case "L": {
      add(center);
      const i = alignedDir(origin, center, dirs);
      if (i !== null) {
        const step = (dirs[i] as FightDir).delta;
        for (let n = 1; n <= size; n++) add(center + step * n);
      }
      break;
    }
    case "T": {
      const i = alignedDir(origin, center, dirs);
      if (i === null) return only("T-unaligned");
      add(center);
      // Perpendiculares: dir-2 y dir+2 (una posición atrás y una adelante entre b d f h).
      for (const j of [(i + 3) % 4, (i + 1) % 4]) {
        const d = dirs[j] as FightDir;
        for (let n = size; n >= 0; n--) addXY(c.x + d.vx * n, c.y + d.vy * n);
      }
      break;
    }
  }
  return { cells: [...out], exact: true };
}

export function zoneCells(
  zone: string,
  center: number,
  origin: number,
  mapWidth: number,
  mapHeight = 17,
  cellCount = cellCountFor(mapWidth, mapHeight),
): number[] {
  return zoneInfo(zone, center, origin, mapWidth, mapHeight, cellCount).cells;
}
