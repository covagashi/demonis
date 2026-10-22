/**
 * Línea de visión del servidor (sprint 17 T3, F6). Implementa `PathFinding.checkView` y
 * `checkCellView` (`02-game/src/common/PathFinding.java:2563-2629, 2637-2666`) con
 * `GameCase.blockLoS`/`isEmpty` (`area/map/GameCase.java:153-161, 269-278`) y
 * `getCaseCoordonnee` (`GameCase.java:238-249`). La altura de cada celda es
 * `serverHeight(celda)` (`GameCase.height`, que en los mapas modernos de la 1.8.102 sale del
 * terreno moderno: `GameCase.java:81-96`, T3b). El algoritmo del cliente Flash
 * (`Pathfinding.as:502-588`, sin alturas) no se implementa: dice «sí» donde el servidor responde
 * `Im1174`.
 *
 * `(int)` de Java es `Math.trunc`; `Math.round` de Java es `Math.round` de JS (no
 * `floor(v + 0.5)`, ver `javaRound`). Una celda que no existe devuelve `false` (en Java sería una
 * excepción).
 */

import { cellToXY } from "./grid";
import { type CellData, serverHeight } from "./mapdata";
import type { PathMap } from "./pathfinding";

export interface LosTrace {
  visible: boolean;
  /** Celdas consultadas por `cellView`, en orden y con repeticiones. */
  visited: number[];
  /** Celda que devolvió `false`; `null` si `visible`. */
  blockedAt: number | null;
}

/**
 * `Math.round` de Java para finitos: el entero más cercano y, en el empate, hacia `+∞`, igual que
 * `Math.round` de JS. No vale `Math.floor(v + 0.5)`: con `v = 0.49999999999999994` la suma
 * redondea a 1 y da 1 donde Java da 0 (mapa 10000, `15 -> 74`).
 */
const javaRound = (v: number): number => Math.round(v);

/** `occupied` = celdas con un luchador visible. */
export function lineOfSightTrace(
  map: PathMap,
  from: number,
  to: number,
  occupied: ReadonlySet<number>,
): LosTrace {
  const visited: number[] = [];
  const w = map.width;
  const cellFrom = map.cells[from];
  const cellTo = map.cells[to];
  if (cellFrom === undefined || cellTo === undefined) {
    return { visible: false, visited, blockedAt: null };
  }
  const s = cellToXY(from, w);
  const e = cellToXY(to, w);

  // Altura del rayo en cada extremo: 1,5 si la celda deja ver y otros 1,5 si además no hay
  // luchador visible encima (`blockLoS`).
  const rayZ = (id: number, c: CellData): number => {
    const los = c.lineOfSight === 1;
    return Math.trunc(
      serverHeight(c) + (los ? 1.5 : 0) + (los && !occupied.has(id) ? 1.5 : 0),
    );
  };
  const zS = rayZ(from, cellFrom);
  const zE = rayZ(to, cellTo);
  const dz = zE - zS;
  const maxD = Math.max(Math.abs(s.y - e.y), Math.abs(s.x - e.x));

  const cellView = (x: number, y: number, last: boolean): boolean => {
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    const id = tx * w + ty * (w - 1);
    visited.push(id);
    const c = map.cells[id];
    if (c === undefined) return false;
    const d = Math.max(Math.abs(s.y - ty), Math.abs(s.x - tx));
    const zRay = maxD !== 0 && dz !== 0 ? (d / maxD) * dz + zS : zS;
    const blockedByFighter =
      occupied.has(id) && d !== 0 && !last && !(tx === e.x && ty === e.y);
    if (
      c.lineOfSight === 1 &&
      c.active === 1 &&
      serverHeight(c) <= zRay &&
      !blockedByFighter
    ) {
      return true;
    }
    return last;
  };
  const blocked = (): LosTrace => ({
    visible: false,
    visited,
    blockedAt: visited[visited.length - 1] ?? null,
  });

  // Con `s.x == e.x` el bucle exterior no corre y la pendiente infinita no se usa.
  const slope = (s.y - e.y) / (s.x - e.x);
  const icpt = s.y - slope * s.x;
  const xd = e.x - s.x >= 0 ? 1 : -1;
  const yd = e.y - s.y >= 0 ? 1 : -1;
  let cy = s.y;
  let xo = s.x + 0.5 * xd;
  while (xo * xd <= e.x * xd) {
    const yos = slope * xo + icpt;
    const lo = javaRound(yos);
    const hi = Math.ceil(yos - 0.5);
    const up = yd > 0 ? lo : hi;
    const down = yd > 0 ? hi : lo;
    for (let yy = cy; yy * yd <= down * yd; yy += yd) {
      if (!cellView(xo - xd / 2, yy, false)) return blocked();
    }
    cy = up;
    xo += xd;
  }
  let yy = cy;
  for (; yy * yd <= e.y * yd; yy += yd) {
    if (!cellView(xo - 0.5 * xd, yy, false)) return blocked();
  }
  if (!cellView(xo - 0.5 * xd, yy - yd, true)) return blocked();
  return { visible: true, visited, blockedAt: null };
}

export function lineOfSight(
  map: PathMap,
  from: number,
  to: number,
  occupied: ReadonlySet<number>,
): boolean {
  return lineOfSightTrace(map, from, to, occupied).visible;
}
