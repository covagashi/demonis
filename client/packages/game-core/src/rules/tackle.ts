/**
 * Placaje (sprint 17 T4). Probabilidad de escapar: `Formulas.getTacleChance` y
 * `calculateTackleEscapeChance` (`02-game/src/common/Formulas.java:477-509`). Corte del camino:
 * `PathFinding.getEnemyFighterArround` (`PathFinding.java:454-474`) y `isValidPath` (:27-82,
 * :545-600). Las vecinas `b d f h` se calculan con sumas de id, sin filtro de borde. `(int)` de
 * Java es `Math.trunc` (la división entera de Java trunca hacia cero).
 */

/**
 * Probabilidad de escapar en porcentaje (puede ser <0 o >100). Los agilidades llevan ya sumado el
 * bonus de agilidad; `escapeM` es la huida del que se mueve y `tackleP` el placaje del placador.
 * Estado 95 del placador: 100.
 */
export function tackleEscapeChance(
  agiM: number,
  escapeM: number,
  agiP: number,
  tackleP: number,
  tacklerHasState95 = false,
): number {
  if (tacklerHasState95) return 100;
  const aM = Math.max(0, agiM + escapeM);
  const aP = Math.max(0, agiP + tackleP);
  let div = aM + aP + 50;
  if (div === 0) div = 1;
  return Math.trunc((300 * (aM + 25)) / div) - 100;
}

/**
 * Enemigos en las 4 vecinas `+w, +(w-1), -w, -(w-1)`; solo cuentan ids en `[0, cellCount)`.
 * Devuelve el número de vecinas con enemigo (0 a 4).
 */
export function enemiesAround(
  cell: number,
  mapWidth: number,
  cellCount: number,
  enemyCells: ReadonlySet<number>,
): number {
  const w = mapWidth;
  let n = 0;
  for (const delta of [w, w - 1, -w, -(w - 1)]) {
    const id = cell + delta;
    if (id >= 0 && id < cellCount && enemyCells.has(id)) n++;
  }
  return n;
}

/**
 * Prefijo del camino hasta la primera celda (índice >= 1) con 1 a 3 enemigos alrededor. `cells[0]`
 * es el origen y nunca corta. Con 0 o 4 enemigos no se para.
 */
export function truncateAtTackle(
  cells: readonly number[],
  map: { width: number; cellCount: number },
  enemyCells: ReadonlySet<number>,
): number[] {
  for (let i = 1; i < cells.length; i++) {
    const n = enemiesAround(
      cells[i] as number,
      map.width,
      map.cellCount,
      enemyCells,
    );
    if (n >= 1 && n <= 3) return cells.slice(0, i + 1);
  }
  return [...cells];
}
