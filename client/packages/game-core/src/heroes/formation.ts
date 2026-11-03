/**
 * Celda de destino de un seguidor según la formación (sprint 20, T7; diseño propio en
 * `docs/heroes-formations.md`, el AS2 original no está desensamblado). Firma congelada por T1
 * (`docs/heroes.md` §14). Determinista: sin azar ni reloj; los conjuntos solo se consultan con
 * `has`, así que su orden de inserción no influye.
 *
 * Coordenadas lógicas de C5 (`cellToXY`, `PathFinding.java:2278-2291`): `x+1` es la dirección 1
 * (`+w`, abajo a la derecha en pantalla) e `y+1` la 3 (`+(w-1)`, abajo a la izquierda).
 */

import { cellToXY, directionDeltas, distance, xyToCell } from "../rules/grid";
import { findPath, type PathMap } from "../rules/pathfinding";
import type { FollowFormation, FormationInput } from "./types";

type Offset = readonly [number, number];

/** Manhattan 1 en el orden del documento. */
const AXES_1: readonly Offset[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
/** Diagonales lógicas (Manhattan 2, contiguas en pantalla). */
const DIAGONALS_1: readonly Offset[] = [
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

const scale = (list: readonly Offset[], k: number): Offset[] =>
  list.map(([x, y]) => [x * k, y * k] as const);

/** Anillo de Manhattan 2 en sentido horario en pantalla, desde arriba. */
const RING_2: readonly Offset[] = [
  [-1, -1],
  [0, -2],
  [1, -1],
  [2, 0],
  [1, 1],
  [0, 2],
  [-1, 1],
  [-2, 0],
];
/** Anillo de Manhattan 3 en sentido horario en pantalla, desde arriba (no hay celda en la vertical). */
const RING_3: readonly Offset[] = [
  [-1, -2],
  [0, -3],
  [1, -2],
  [2, -1],
  [3, 0],
  [2, 1],
  [1, 2],
  [0, 3],
  [-1, 2],
  [-2, 1],
  [-3, 0],
  [-2, -1],
];

const OFFSETS: Readonly<
  Record<Exclude<FollowFormation, "line">, readonly Offset[]>
> = {
  compact: [...AXES_1, ...DIAGONALS_1, ...scale(AXES_1, 2)],
  cross: [...AXES_1, ...scale(AXES_1, 2), ...scale(AXES_1, 3)],
  circle: [...RING_2, ...RING_3],
  spread: [
    ...scale(AXES_1, 2),
    ...scale(DIAGONALS_1, 2),
    ...scale(AXES_1, 4),
    ...scale(DIAGONALS_1, 4),
  ],
};

/** Largo de `line`: `k·b` con `k = 1..8`. */
const LINE_LENGTH = 8;
/** Radio de la búsqueda de respaldo (Manhattan lógica). */
const FALLBACK_RADIUS = 6;

/**
 * Vector lógico de cada dirección 0 a 7: el de su delta de id (`directionDeltas`), igual para
 * cualquier ancho porque `xyToCell` es lineal (`+1 = +w - (w-1)` es `(1,-1)`, y así el resto).
 */
const DIRECTION_VECTORS: readonly Offset[] = [
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
];
/** Sin paso, el maestro «miraba» hacia la dirección 1: detrás queda `(-1,0)`. */
const DEFAULT_STEP: Offset = [1, 0];

function offsetsFor(input: FormationInput): readonly Offset[] {
  if (input.formation !== "line") return OFFSETS[input.formation];
  const [vx, vy] =
    (input.lastStepDir === null
      ? undefined
      : DIRECTION_VECTORS[input.lastStepDir]) ?? DEFAULT_STEP;
  const out: Offset[] = [];
  for (let k = 1; k <= LINE_LENGTH; k++) out.push([-vx * k, -vy * k]);
  return out;
}

/** Id de la celda en `(x, y)` si existe en el mapa; `null` si cae fuera (sin envolver por el borde). */
function cellAt(map: PathMap, x: number, y: number): number | null {
  const id = xyToCell(x, y, map.width);
  if (id < 0 || id >= map.cellCount || map.cells[id] === undefined) return null;
  const back = cellToXY(id, map.width);
  return back.x === x && back.y === y ? id : null;
}

/** La celda sirve como hueco por sí sola (sin mirar el camino). */
function isSlot(map: PathMap, id: number, input: FormationInput): boolean {
  if (id === input.anchor) return false;
  if (input.reserved.has(id) || input.occupied.has(id)) return false;
  const c = map.cells[id];
  if (c === undefined) return false;
  return (
    c.active !== 0 &&
    c.serverWalkable &&
    c.movement >= 2 &&
    !c.isTrigger &&
    !c.isUnwalkableObject &&
    c.modernRoleplayWalkable !== false
  );
}

/**
 * `findPath` llega exactamente: termina en `to` y cada paso es contiguo al anterior. `findPath`
 * corta el camino en una celda `movement 0` (C5): el tramo que devuelve entonces no empieza junto
 * a `from` o no acaba en `to`.
 */
function reaches(
  map: PathMap,
  from: number,
  to: number,
  input: FormationInput,
): boolean {
  const path = findPath(map, from, to, {
    fight: false,
    diagonals: input.canMoveAllDirections,
    blockers: input.occupied,
  });
  if (path === null) return false;
  if (path.length === 0) return from === to;
  if (path[path.length - 1] !== to) return false;
  const deltas = directionDeltas(map.width);
  const allowed = input.canMoveAllDirections
    ? deltas
    : deltas.filter((_, i) => i % 2 === 1);
  let prev = from;
  for (const cell of path) {
    if (!allowed.includes(cell - prev)) return false;
    prev = cell;
  }
  return true;
}

/** Celda elegida, `anchor` si la ruta es salida, o `null` («Sin hueco libre»). */
export function formationTarget(input: FormationInput): number | null {
  if (input.exit) return input.anchor;
  const { map, anchor, start } = input;
  const w = map.width;
  if (anchor < 0 || anchor >= map.cellCount || map.cells[anchor] === undefined)
    return null;
  if (start < 0 || start >= map.cellCount || map.cells[start] === undefined)
    return null;

  const origin = cellToXY(anchor, w);
  const fits = (id: number): boolean =>
    isSlot(map, id, input) && reaches(map, start, id, input);

  for (const [dx, dy] of offsetsFor(input)) {
    const id = cellAt(map, origin.x + dx, origin.y + dy);
    if (id !== null && fits(id)) return id;
  }

  // Respaldo: anillos de Manhattan 1 a 6 alrededor del ancla, por (distancia, id).
  const ring: number[][] = Array.from(
    { length: FALLBACK_RADIUS + 1 },
    () => [],
  );
  for (let dx = -FALLBACK_RADIUS; dx <= FALLBACK_RADIUS; dx++) {
    const rest = FALLBACK_RADIUS - Math.abs(dx);
    for (let dy = -rest; dy <= rest; dy++) {
      const id = cellAt(map, origin.x + dx, origin.y + dy);
      if (id === null) continue;
      const d = distance(anchor, id, w);
      if (d >= 1) ring[d]?.push(id);
    }
  }
  for (const cells of ring) {
    cells.sort((a, b) => a - b);
    for (const id of cells) if (fits(id)) return id;
  }
  return null;
}
