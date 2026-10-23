/**
 * Sistemas del mundo del sprint 24 (ampliación de C4: `SessionState.world`). Cada tarea añade
 * su campo en su propio fichero de estado: T2 pone `zaap`; T3, T4 y T5 añaden `craft`, `mount`,
 * `park`, `houses`, `codePad` y `harvest` según el contrato del sprint.
 */

import type { ZaapState } from "./zaap";

export interface WorldSystemsState {
  zaap: ZaapState;
}

export function createWorldSystemsState(): WorldSystemsState {
  return { zaap: null };
}
