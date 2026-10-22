/**
 * A* del cliente Flash 1.43.7 (contrato C5, sprint 11 T4).
 *
 * El servidor no calcula caminos de jugadores: solo valida el que llega (`GA001`). Este A*
 * replica los costes del cliente para producir el mismo camino. Fuente: VERIFICADO-CLIENTE
 * `ank/battlefield/utils/Pathfinding.as:14-228` (descrito con palabras propias en
 * `sprints/sprint-11-nucleo-mapa.md`, «A* del cliente»); `docs/research/04-reglas-cliente.md`
 * §3.1. La tabla de casos del sprint es un cálculo de referencia: si el oráculo (T6) discrepa,
 * manda el oráculo.
 *
 * Revisión final (OPUS): los pasos 1 a 7 se comprobaron instrucción a instrucción contra el
 * bytecode AVM1 de `ank.battlefield.utils.Pathfinding.pathFind` en
 * `Demonis/03-retro/resources/app/retroclient/loader.swf` (deltas y costes en ese orden, `+0.5`
 * por cambio de dirección, `+3` por índice par, selección con `Enumerate2` y `<` estricto,
 * reasignación en sitio). Dos rarezas del Flash NO se replican a propósito (ver
 * `docs/decisions.md`, sprint 11): no marca triggers ni objetos 7020 en la última celda del mapa
 * (bucle hasta `length - 1`) y con `bIgnoreSprites` deja de esquivar triggers.
 *
 * Algoritmo:
 *  1. Vecindario. 8 direcciones: deltas `[+1, +w, +(2w-1), +(w-1), -1, -w, -(2w-1), -(w-1)]` y
 *     coste base `[1.5, 1, 1.5, 1, 1.5, 1, 1.5, 1]`. 4 direcciones: `[+w, +(w-1), -w, -(w-1)]`
 *     (las direcciones 1, 3, 5, 7) y coste base 1.
 *  2. Nodo inicial: `g = 0`, `v = 0`, `f = h`, sin dirección (`d` indefinida).
 *  3. Se toma del conjunto abierto el nodo de menor `f`. Empates: el conjunto abierto es un
 *     `Map` con orden de inserción que se recorre de la entrada MÁS RECIENTE a la más antigua
 *     y se queda con la primera de `f` estrictamente menor (AVM1 enumera con `for..in` de la
 *     propiedad más reciente a la más antigua). Reasignar un nodo ya abierto no cambia su
 *     posición; uno que vuelve de cerrados se inserta como nuevo. Si el abierto se vacía: `null`.
 *  4. Para cada vecino `n` se descarta si: no existe o salta de borde (`|dx pantalla| > 53`);
 *     `|nivel(n) - nivel(cur)| >= 2`; no está activo; `movement(n) == 1` y no es el destino;
 *     está en `blockers` y (hay pelea o no es el destino); fuera de pelea, no es el destino y es
 *     trigger; no es el destino y es objeto no caminable (7020).
 *     Las celdas con `movement 0` NO se descartan: cuestan +1000 y el paso 7 corta ahí.
 *  5. Coste: `v' = cur.v + base[i] + (movement(n) in {0, 1} ? 1000 + (i par ? 3 : 0) : 0)
 *     + (n es destino con movement 1 ? -1000 : (i == cur.d ? 0 : 0.5) + (5 - movement(n)) / 3)`
 *     y `g' = cur.g + base[i]`. El +0.5 por cambio de dirección existe en el bytecode; el primer
 *     paso siempre lo paga (el nodo inicial no tiene `d`).
 *  6. Se guarda `n` en abierto (`h` = euclídea lógica a destino, `f = v' + h`, `d = i`) si no
 *     está en abierto ni en cerrados o su `v` guardado es mayor que `v'`, y además `g' <=
 *     maxSteps` (por defecto 500). Si estaba en cerrados, se quita. Al terminar de expandir,
 *     `cur` pasa a cerrados.
 *  7. Reconstrucción del destino hacia atrás hasta el origen (excluido): un nodo con `movement 0`
 *     vacía lo acumulado y no se añade; el resto se añade delante. Resultado: celdas SIN la de
 *     origen; `from == to` da `[]`.
 *
 * En pelea, `movement` es `fightMovement(celda)` (sprint 17 T3b): igual que `movement` salvo en
 * los mapas con terreno moderno de la 1.8.102, donde manda `terrain.fight` del servidor.
 */

import { CELL_W } from "./constants";
import { cellToScreen, cellToXY } from "./grid";
import { type CellData, fightMovement } from "./mapdata";

/** Lo que necesita `findPath` de un mapa; `MapState` lo cumple. */
export interface PathMap {
  readonly width: number;
  readonly cellCount: number;
  readonly cells: ReadonlyArray<CellData>;
}

export interface FindPathOptions {
  /** En pelea: sin triggers libres y los `blockers` bloquean también el destino. */
  fight: boolean;
  /** 8 direcciones si `true`, 4 si `false`. */
  diagonals: boolean;
  /** Límite del coste base acumulado (por defecto 500; en pelea, los PM). */
  maxSteps?: number;
  /** Celdas ocupadas por sprites que bloquean (las calcula quien llama). */
  blockers?: ReadonlySet<number>;
}

const DEFAULT_MAX_STEPS = 500;
const BASE_COST_8 = [1.5, 1, 1.5, 1, 1.5, 1, 1.5, 1] as const;

interface Node {
  cell: number;
  g: number;
  v: number;
  f: number;
  /** Índice de vecindario con el que se llegó; `undefined` en el nodo inicial. */
  d: number | undefined;
  level: number;
  m: number;
  parent: Node | null;
}

function neighborhood(
  w: number,
  diagonals: boolean,
): { deltas: readonly number[]; base: readonly number[] } {
  return diagonals
    ? {
        deltas: [1, w, 2 * w - 1, w - 1, -1, -w, -(2 * w - 1), -(w - 1)],
        base: BASE_COST_8,
      }
    : { deltas: [w, w - 1, -w, -(w - 1)], base: [1, 1, 1, 1] };
}

/** Camino de `from` a `to` sin la celda de origen, o `null` si no existe. */
export function findPath(
  map: PathMap,
  from: number,
  to: number,
  opts: FindPathOptions,
): number[] | null {
  const { width: w, cellCount, cells } = map;
  const fromCell = cells[from];
  const toCell = cells[to];
  if (
    fromCell === undefined ||
    toCell === undefined ||
    from < 0 ||
    to < 0 ||
    from >= cellCount ||
    to >= cellCount
  ) {
    return null;
  }
  if (from === to) return [];

  const maxSteps = opts.maxSteps ?? DEFAULT_MAX_STEPS;
  const blockers = opts.blockers;
  const { deltas, base } = neighborhood(w, opts.diagonals);
  const goal = cellToXY(to, w);
  // `goalDistEstimate` del Flash: `Math.sqrt(pow(dx, 2) + pow(dy, 2))`. No `Math.hypot`: en V8
  // difiere en 1 ulp para muchos pares enteros y las comparaciones de `f` son estrictas.
  const heuristic = (cell: number): number => {
    const p = cellToXY(cell, w);
    const dx = p.x - goal.x;
    const dy = p.y - goal.y;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const start: Node = {
    cell: from,
    g: 0,
    v: 0,
    f: heuristic(from),
    d: undefined,
    level: fromCell.groundLevel,
    m: fromCell.movement,
    parent: null,
  };
  const open = new Map<number, Node>([[from, start]]);
  const closed = new Map<number, Node>();

  while (open.size > 0) {
    // Más reciente a más antigua, primera de f estrictamente menor.
    const entries = Array.from(open.values());
    let cur = entries[entries.length - 1] as Node;
    for (let k = entries.length - 2; k >= 0; k--) {
      const candidate = entries[k] as Node;
      if (candidate.f < cur.f) cur = candidate;
    }
    open.delete(cur.cell);

    if (cur.cell === to) return reconstruct(cur);

    const curX = cellToScreen(cur.cell, w).x;
    for (let i = 0; i < deltas.length; i++) {
      const n = cur.cell + (deltas[i] as number);
      const cell = cells[n];
      if (cell === undefined || n < 0 || n >= cellCount) continue;
      if (Math.abs(cellToScreen(n, w).x - curX) > CELL_W) continue;
      if (Math.abs(cell.groundLevel - cur.level) >= 2) continue;
      if (cell.active === 0) continue;
      const isGoal = n === to;
      // En pelea, `movement` con el terreno moderno de la 1.8.102 (`fightMovement`, T3b).
      const m = opts.fight ? fightMovement(cell) : cell.movement;
      if (m === 1 && !isGoal) continue;
      if (blockers?.has(n) && (opts.fight || !isGoal)) continue;
      if (!opts.fight && !isGoal && cell.isTrigger) continue;
      if (!isGoal && cell.isUnwalkableObject) continue;

      const endMov1 = isGoal && m === 1;
      const step = base[i] as number;
      const v =
        cur.v +
        step +
        (m === 0 || m === 1 ? 1000 + (i % 2 === 0 ? 3 : 0) : 0) +
        (endMov1 ? -1000 : (i === cur.d ? 0 : 0.5) + (5 - m) / 3);
      const g = cur.g + step;

      const known = open.get(n) ?? closed.get(n);
      if ((known === undefined || known.v > v) && g <= maxSteps) {
        closed.delete(n);
        const h = heuristic(n);
        const node: Node = {
          cell: n,
          g,
          v,
          f: v + h,
          d: i,
          level: cell.groundLevel,
          m,
          parent: cur,
        };
        // `set` sobre una clave existente conserva su posición en el orden de inserción.
        open.set(n, node);
      }
    }
    closed.set(cur.cell, cur);
  }
  return null;
}

/** Paso 7: del destino hacia atrás; un `movement 0` descarta lo acumulado y a sí mismo. */
function reconstruct(goal: Node): number[] {
  const path: number[] = [];
  let node: Node = goal;
  while (node.parent !== null) {
    if (node.m === 0) path.length = 0;
    else path.unshift(node.cell);
    node = node.parent;
  }
  return path;
}
