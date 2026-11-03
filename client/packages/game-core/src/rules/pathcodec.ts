/**
 * Codificación y expansión de caminos (contrato C5, sprint 11 T3).
 *
 * Fuentes: servidor `02-game/src/common/CryptManager.java:24-49` (códigos de celda) y
 * `game/GameClient.java:6653-6791` (`GA001` y difusión); VERIFICADO-CLIENTE
 * `ank/battlefield/utils/Compressor.as:135-243` (`compressPath`, `makeLightPath`,
 * `makeFullPath`); `docs/research/04-reglas-cliente.md` §2.1-2.2.
 *
 * Un camino comprimido son bloques de 3 caracteres `<dir><cellHi><cellLo>`: la letra de la
 * dirección con la que se LLEGA a la celda del bloque y el código de 2 caracteres de esa celda.
 */

import { HASH } from "./constants";
import { directionBetween } from "./directions";
import { directionDeltas } from "./grid";

/** Un bloque de un camino comprimido. */
export interface PathStep {
  /** 0..63 según el carácter; solo 0..7 son direcciones válidas. */
  dir: number;
  cell: number;
}

/** `HASH[id/64] + HASH[id%64]` (`CryptManager.java:24-28`). */
export function cellToCode(cellId: number): string {
  return `${HASH.charAt(Math.floor(cellId / 64))}${HASH.charAt(cellId % 64)}`;
}

/**
 * `(idx(c0) & 0x0F) << 6 | idx(c1)` (`Compressor.as:196`): el cliente solo usa los 4 bits bajos
 * del primer carácter, así que el máximo es 1023. Un carácter fuera de `HASH` da `NaN`.
 */
export function codeToCell(code: string): number {
  const hi = HASH.indexOf(code.charAt(0));
  const lo = HASH.indexOf(code.charAt(1));
  if (code.length !== 2 || hi < 0 || lo < 0) return Number.NaN;
  return ((hi & 0x0f) << 6) | lo;
}

/**
 * Comprime un camino completo (`cells[0]` es el origen) a bloques sin la celda de origen. Las
 * direcciones salen de `directionBetween` entre celdas consecutivas. Solo se conservan los
 * puntos donde cambia la dirección y la celda final (`makeLightPath`): recorriendo los pasos de
 * atrás hacia delante, se mantiene un paso si su dirección difiere de la del último conservado.
 */
export function encodePath(cells: readonly number[], mapWidth: number): string {
  const steps: PathStep[] = [];
  for (let i = 1; i < cells.length; i++) {
    const from = cells[i - 1] as number;
    const to = cells[i] as number;
    steps.push({ dir: directionBetween(from, to, mapWidth), cell: to });
  }
  const kept: PathStep[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as PathStep;
    const last = kept[0];
    if (last === undefined || last.dir !== step.dir) kept.unshift(step);
  }
  return kept.map((s) => `${HASH.charAt(s.dir)}${cellToCode(s.cell)}`).join("");
}

/**
 * Bloques de 3 caracteres a `PathStep[]`. Una longitud que no es múltiplo de 3 o un carácter
 * fuera de `HASH` devuelve `[]`. El difundido por el servidor (`GA...;a<origen><bloques>`) lleva
 * un primer bloque `a` + celda de origen, que sale como un paso más.
 */
export function decodePath(s: string): PathStep[] {
  if (s.length % 3 !== 0) return [];
  const steps: PathStep[] = [];
  for (let i = 0; i < s.length; i += 3) {
    const dir = HASH.indexOf(s.charAt(i));
    const cell = codeToCell(s.slice(i + 1, i + 3));
    if (dir < 0 || Number.isNaN(cell)) return [];
    steps.push({ dir, cell });
  }
  return steps;
}

/**
 * Camino completo celda a celda (`makeFullPath`): se parte de la celda del primer bloque y, para
 * cada bloque siguiente, se suma el delta de su dirección hasta alcanzar su celda. Devuelve
 * `null` si tras `2w+1` sumas no se alcanza, si la dirección no está en `a..h` o si alguna celda
 * sale de `[0, cellCount)`. `[]` si no hay bloques.
 */
export function expandPath(
  steps: readonly PathStep[],
  mapWidth: number,
  cellCount: number,
): number[] | null {
  const first = steps[0];
  if (first === undefined) return [];
  if (first.cell < 0 || first.cell >= cellCount) return null;
  const deltas = directionDeltas(mapWidth);
  const limit = 2 * mapWidth + 1;
  const path = [first.cell];
  let current = first.cell;
  for (let i = 1; i < steps.length; i++) {
    const step = steps[i] as PathStep;
    const delta = deltas[step.dir];
    if (delta === undefined) return null;
    let sums = 0;
    while (current !== step.cell) {
      if (sums >= limit) return null;
      current += delta;
      sums++;
      if (current < 0 || current >= cellCount) return null;
      path.push(current);
    }
  }
  return path;
}
