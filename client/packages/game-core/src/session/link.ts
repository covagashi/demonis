/**
 * `reduceLink`: aplica un evento del enlace (estado del transporte ya atribuido a `login` o
 * `game`). Tabla del sprint 04, filas `reduceLink`. Puro; devuelve el mismo objeto si no cambia.
 */

import type { LinkEvent, LinkState, SessionState } from "../state/types";

export function reduceLink(
  state: SessionState,
  ev: LinkEvent,
  _now: number,
): SessionState {
  const quiet = ev.status === "connecting" || ev.status === "open";
  const link: LinkState = {
    role: ev.role,
    status: ev.status,
    detail: quiet ? null : (ev.detail ?? null),
  };
  // Un cierre no esperado (todos salvo el del login tras `AYK`, incluso los que pide la propia
  // sesión) acaba la sesión; `lastError` se conserva porque la UI lo enseña.
  const phase =
    ev.status === "closed" && !ev.expected && state.phase !== "idle"
      ? "closed"
      : state.phase;
  if (
    phase === state.phase &&
    state.link.role === link.role &&
    state.link.status === link.status &&
    state.link.detail === link.detail
  ) {
    return state;
  }
  return { ...state, phase, link };
}
