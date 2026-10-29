/**
 * Punto de enganche del modo táctico con la vista del mundo (sprint 34, T3). T1 y T2 (worktree
 * s34-t12) exponen `WorldView.setTacticMode(on, colorful)`; aquí se define la interfaz mínima que
 * esperamos y el único sitio donde se llamará, para que la integración sea una línea.
 */

import { isTacticMode } from "./tacticStore";

/** Lo que el render de T1/T2 debe ofrecer. */
export interface TacticViewTarget {
  setTacticMode(on: boolean, colorful: boolean): void;
}

/**
 * Aplica el estado de la sesión a la vista. Stub tipado: la integración real (llamar desde
 * `WorldHost` al cambiar `tacticStore`, `combat.colorfulTactic` o la sesión activa) se hace al unir
 * s34-t12; hasta entonces ningún código de producción lo llama.
 */
export function applyTacticMode(
  view: TacticViewTarget,
  sessionId: string,
  colorful: boolean,
): void {
  view.setTacticMode(isTacticMode(sessionId), colorful);
}
