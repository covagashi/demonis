/**
 * Aritmética del movimiento (contrato C5, sprint 14 T2). Fuentes: `docs/research/04-reglas-cliente.md`
 * §3.3 (corregido por el sprint 14: `runLimit` 3 para jugadores y 6 para el resto);
 * VERIFICADO-CLIENTE `ank/battlefield/SpriteHandler.as:496-604` (modo y `runLimit`),
 * `ank/battlefield/mc/Sprite.as:25-27, 244-374` (velocidades, ajustes, profundidad).
 *
 * Todo en píxeles de Flash y milisegundos. Sin DOM ni reloj: el llamador pasa `t`.
 */

import type { ActorType as ActorKind } from "@dc/protocol";

import { HALF_LEVEL_H } from "./constants";
import { directionFromPixels } from "./directions";
import { cellToScreen, type Point, rootY } from "./grid";
import type { CellData } from "./mapdata";

export type MoveMode = "walk" | "run" | "slide";

/** Retardo mínimo entre clics de movimiento (ms). */
export const CLICK_MIN_DELAY = 800;
/** `runLimit` de jugadores, mutantes y de todos en pelea. */
export const RUN_LIMIT_CHARACTER = 3;
/** `runLimit` del resto fuera de pelea (PNJ, grupos, monturas de cercado). */
export const RUN_LIMIT_OTHER = 6;

export interface MoveStep {
  cell: number;
  /** Dirección de 8 (`directionFromPixels(..., true)` sobre `rootY`). */
  dir: number;
  from: Point;
  to: Point;
  startMs: number;
  endMs: number;
  /** `start` si la celda del paso es mayor que la anterior (el `zIndex` cambia al empezar). */
  depthAt: "start" | "end";
}

export interface MoveTimeline {
  steps: MoveStep[];
  totalMs: number;
}

export interface MovementMap {
  readonly width: number;
  readonly cells: ReadonlyArray<CellData>;
}

/**
 * Modo de un movimiento: `forced` gana; si no, `run` si el camino completo (con la celda de
 * origen) supera el `runLimit`.
 */
export function selectMoveMode(
  pathLength: number,
  actorKind: ActorKind,
  fighting: boolean,
  forced?: MoveMode,
): MoveMode {
  if (forced !== undefined) return forced;
  const character =
    actorKind === "player" ||
    actorKind === "mutant" ||
    actorKind === "fighterPlayer";
  const limit = fighting || character ? RUN_LIMIT_CHARACTER : RUN_LIMIT_OTHER;
  return pathLength > limit ? "run" : "walk";
}

/** Velocidad base en px/ms según modo, montura y dirección (`Sprite.as:25-27`). */
function baseSpeed(mode: MoveMode, mounted: boolean, dir: number): number {
  const horizontal = dir === 0 || dir === 4;
  if (mode === "slide") return 0.25;
  if (mode === "run") {
    if (mounted) return horizontal ? 0.23 : 0.2;
    return horizontal ? 0.17 : 0.15;
  }
  return horizontal ? 0.07 : 0.06;
}

/** Punto del sprite sobre una celda: centro con `y - 10` si no es plana (`HALF_LEVEL_H`). */
function spotOf(map: MovementMap, cell: number): Point {
  const c = map.cells[cell];
  const p = cellToScreen(cell, map.width, c?.groundLevel ?? 7);
  return c !== undefined && c.groundSlope !== 1
    ? { x: p.x, y: p.y - HALF_LEVEL_H }
    : p;
}

function rootOf(map: MovementMap, cell: number): number {
  return rootY(cell, map.width, map.cells[cell]?.groundLevel ?? 7);
}

/**
 * Línea de tiempo de un camino completo (incluye la celda de origen). Un paso por par de celdas
 * consecutivas; el primero parte de `opts.from` si viene. Pasos entre la misma celda duran 0.
 */
export function movementTimeline(
  map: MovementMap,
  cells: readonly number[],
  opts: { mode: MoveMode; mounted: boolean; from?: Point },
): MoveTimeline {
  const steps: MoveStep[] = [];
  let t = 0;
  let prevDir = 0;
  let cursor: Point | null = null;
  for (let i = 1; i < cells.length; i++) {
    const prev = cells[i - 1] as number;
    const cell = cells[i] as number;
    const from: Point =
      i === 1 ? (opts.from ?? spotOf(map, prev)) : (cursor as Point);
    const to = spotOf(map, cell);
    cursor = to;
    let duration = 0;
    let dir = prevDir;
    if (prev !== cell) {
      dir = directionFromPixels(
        cellToScreen(prev, map.width).x,
        rootOf(map, prev),
        cellToScreen(cell, map.width).x,
        rootOf(map, cell),
        true,
      );
      let speed = baseSpeed(opts.mode, opts.mounted, dir);
      const a = map.cells[prev];
      const b = map.cells[cell];
      if (a !== undefined && b !== undefined) {
        if (b.groundLevel < a.groundLevel) speed += 0.01;
        else if (b.groundLevel > a.groundLevel) speed -= 0.01;
        else if (b.groundSlope !== a.groundSlope) {
          if (b.groundSlope === 1) speed += 0.01;
          else if (a.groundSlope === 1) speed -= 0.01;
        }
      }
      duration = Math.hypot(to.x - from.x, to.y - from.y) / speed;
    }
    prevDir = dir;
    steps.push({
      cell,
      dir,
      from,
      to,
      startMs: t,
      endMs: t + duration,
      depthAt: cell > prev ? "start" : "end",
    });
    t += duration;
  }
  return { steps, totalMs: t };
}

function activeStep(tl: MoveTimeline, t: number): MoveStep | undefined {
  const last = tl.steps[tl.steps.length - 1];
  if (last === undefined) return undefined;
  if (t >= tl.totalMs) return last;
  for (const s of tl.steps) if (t < s.endMs) return s;
  return last;
}

/** Posición en `t` ms: interpolación lineal; antes de 0 el inicio, después del total el final. */
export function positionAt(tl: MoveTimeline, t: number): Point {
  const first = tl.steps[0];
  const last = tl.steps[tl.steps.length - 1];
  if (first === undefined || last === undefined) return { x: 0, y: 0 };
  if (t <= 0) return { ...first.from };
  if (t >= tl.totalMs) return { ...last.to };
  const s = activeStep(tl, t) as MoveStep;
  const len = s.endMs - s.startMs;
  const k = len > 0 ? (t - s.startMs) / len : 1;
  return {
    x: s.from.x + (s.to.x - s.from.x) * k,
    y: s.from.y + (s.to.y - s.from.y) * k,
  };
}

/** Dirección del paso activo (la del último pasado el final; 0 sin pasos). */
export function dirAt(tl: MoveTimeline, t: number): number {
  if (t <= 0) return tl.steps[0]?.dir ?? 0;
  return activeStep(tl, t)?.dir ?? 0;
}

/** Celda lógica: la del último paso con `startMs <= t`; sin pasos, `cells[0]`. */
export function logicalCellAt(
  cells: readonly number[],
  tl: MoveTimeline,
  t: number,
): number {
  let cell = cells[0] as number;
  for (const s of tl.steps) {
    if (s.startMs <= t) cell = s.cell;
    else break;
  }
  return cell;
}
