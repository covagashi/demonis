/**
 * Movimiento de un actor en pantalla (sprint 14, T5): dónde está, hacia dónde mira, qué animación
 * lleva y qué `zIndex` le toca en un instante, a partir de la línea de tiempo de `game-core`
 * (`movementTimeline`). Lógica pura, sin Pixi: la capa de actores la consulta con el reloj de la
 * sesión (`options.now()`), así que una escena reconstruida a mitad de camino dibuja al actor donde
 * va. VERIFICADO-CLIENTE `ank/battlefield/mc/Sprite.as:244-374` (animación y profundidad por paso).
 */

import type { MoveMode, MoveTimeline } from "@dc/game-core/rules";
import { dirAt, type Point, positionAt } from "@dc/game-core/rules";

/** Lo que necesita un movimiento: el camino con su origen, su línea de tiempo y cuándo empezó. */
export interface MotionSource {
  cells: readonly number[];
  timeline: MoveTimeline;
  mode: MoveMode;
  /** Instante (reloj de la sesión) en que empieza el primer paso. */
  startedAt: number;
}

export type MotionAnim = "walk" | "run" | "static";

export interface MotionSample {
  /** Punto del sprite en el espacio del mapa; `null` si el movimiento no tiene pasos. */
  pos: Point | null;
  /** Dirección del paso activo; `null` mientras no ha empezado (conservar la que lleva). */
  dir: number | null;
  anim: MotionAnim;
  /** Celda cuyo `zIndex` toca ahora (`depthAt` de cada paso). */
  depthCell: number;
  /** Celda lógica (`data.cellNum`): la del último paso empezado. */
  logicalCell: number;
  /** Ya terminó el último paso (o no hay ninguno). */
  done: boolean;
}

export class ActorMotion {
  readonly source: MotionSource;
  /** Retraso extra antes del primer paso (seguidores: 200 o 400 ms). */
  readonly delayMs: number;

  constructor(source: MotionSource, delayMs = 0) {
    this.source = source;
    this.delayMs = delayMs;
  }

  /** Ms de la línea de tiempo en `nowMs`. */
  private timeAt(nowMs: number): number {
    return nowMs - this.source.startedAt - this.delayMs;
  }

  /** ¿Ha terminado en `nowMs`? */
  isDone(nowMs: number): boolean {
    return this.timeAt(nowMs) >= this.source.timeline.totalMs;
  }

  sample(nowMs: number): MotionSample {
    const { cells, timeline, mode } = this.source;
    const t = this.timeAt(nowMs);
    const origin = cells[0] as number;
    if (timeline.steps.length === 0) {
      return {
        pos: null,
        dir: null,
        anim: "static",
        depthCell: origin,
        logicalCell: origin,
        done: true,
      };
    }
    const done = t >= timeline.totalMs;
    let depthCell = origin;
    let logicalCell = origin;
    for (const step of timeline.steps) {
      const depthTime = step.depthAt === "start" ? step.startMs : step.endMs;
      if (t >= depthTime) depthCell = step.cell;
      if (t >= step.startMs) logicalCell = step.cell;
    }
    return {
      pos: positionAt(timeline, t),
      dir: t < 0 ? null : dirAt(timeline, t),
      anim: done || t < 0 ? "static" : mode === "run" ? "run" : "walk",
      depthCell,
      logicalCell,
      done,
    };
  }
}
