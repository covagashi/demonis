/**
 * Correspondencia de `FightEvent` a `FxCommand` (sprint 18, T2). Firma congelada por T1; tabla y
 * reglas en `docs/fight-ui.md` §10 (T2) y en la tarea T2 del sprint.
 *
 * `selectWorldModel` la llama con un solo evento cada vez (memoizada por identidad del evento),
 * así que el resultado de un evento no puede depender de los eventos vecinos: lo que haga falta
 * del contexto se lee de `state` (celda del lanzador, clase para la animación de arma).
 */

import type { LangData } from "../lang/types";
import type { FightEvent } from "../state/fight";
import type { SessionState } from "../state/types";
import type { FxCommand } from "../world/types";

/**
 * Comandos de presentación de `events`, en orden. Puro: no envía nada ni toca el estado.
 *
 * Stub de T1: devuelve `[]` (sin efectos en pantalla) hasta que T2 lo implemente; así la tubería
 * `selectWorldModel` → `diffWorld` → `fight.fx` ya funciona sin comandos.
 */
export function fightFxCommands(
  _events: readonly FightEvent[],
  _state: SessionState,
  _lang: LangData,
): FxCommand[] {
  return [];
}
