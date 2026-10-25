/**
 * Selectores de la ventana Gladiatrool (sprint 29 T6, los consume T10). Todo sale de
 * `state.demonis.gladiatrool` y del personaje; sin maquetación.
 */

import type { GladiaRun, GladiaView } from "@dc/protocol";

import type { GladiatroolAwaiting } from "../state/gladiatrool";
import type { SessionState } from "../state/types";

/** Nivel mínimo para entrar (`GladiaRuntime.java:52`). */
export const GLADIATROOL_MIN_LEVEL = 50;
/** Clases nativas que pueden entrar: 1 a 12 (`GladiaPolicy.modernRefused`, `:94`). */
export const GLADIATROOL_MAX_CLASS = 12;

export interface GladiatroolSelection {
  /** Última vista (`YGS`) o `null` si aún no llegó. */
  view: GladiaView | null;
  /** `view.run`: la partida en curso o `null`. */
  run: GladiaRun | null;
  /** Transacción sin confirmar (con `sentAt`) o `null`; la ventana se deshabilita mientras exista. */
  awaiting: GladiatroolAwaiting | null;
  /** Fallo local (`"timeout"`) o `null`. */
  lastError: string | null;
  /** Último `cs` «Gladiatrool : …» sin etiquetas, o `null`. */
  lastCs: string | null;
  /** Hay un combate en curso (`state.fight`): `gladiaExit` se rechaza. */
  inFight: boolean;
  /** Nivel y clase del personaje (`null` fuera del mundo), para el estado «no disponible». */
  level: number | null;
  classId: number | null;
  levelOk: boolean;
  classOk: boolean;
  /** `levelOk && classOk`. */
  eligible: boolean;
}

export function selectGladiatrool(state: SessionState): GladiatroolSelection {
  const g = state.demonis.gladiatrool;
  const level = state.character?.level ?? null;
  const classId = state.character?.classId ?? null;
  const levelOk = level !== null && level >= GLADIATROOL_MIN_LEVEL;
  const classOk =
    classId !== null && classId >= 1 && classId <= GLADIATROOL_MAX_CLASS;
  return {
    view: g.view,
    run: g.view?.run ?? null,
    awaiting: g.awaiting,
    lastError: g.lastError,
    lastCs: g.lastCs,
    inFight: state.fight !== null,
    level,
    classId,
    levelOk,
    classOk,
    eligible: levelOk && classOk,
  };
}
