/**
 * Apuntado de dos toques en combate (sprint 55, T3; maqueta v17, estados `move` y `spell`;
 * `docs/fight-ui.md` §2). Con el dedo no hay ratón por encima: el primer toque en una casilla enseña
 * lo que en el PC sale al pasar el ratón (el camino o la zona del hechizo, con su coste) y el segundo
 * toque en la misma casilla, o el botón «Ir» / «Lanzar» de la tarjeta, lo hace. Máquina de estados
 * pura: no conoce la sesión ni la vista; `WorldInput` le da el contexto de cada toque y aplica el
 * efecto con la misma lógica que el clic del ratón.
 *
 * - `move`: toque en una casilla del alcance = vista previa; otra vez = moverse. Fuera del alcance
 *   quita la vista previa. Toque en un luchador = su ficha (otra vez la cierra).
 * - `spell` (hechizo o arma): toque en una casilla del alcance (también sobre un luchador) = zona;
 *   otra vez = lanzar. Fuera del alcance o fuera del mapa cancela el hechizo, como ✕.
 * - `direct` (colocación, bandera): el toque es el clic, sin vista previa.
 * - `idle` (turno ajeno, espectador): toque en un luchador = su ficha; si no, el clic (no hace nada).
 */

export type AimState =
  | { kind: "none" }
  /** Vista previa en una casilla (camino o zona). */
  | { kind: "cell"; cell: number }
  /** Ficha de un luchador abierta con un toque. */
  | { kind: "fighter"; id: number };

export const NO_AIM: AimState = Object.freeze({ kind: "none" });

export interface AimContext {
  mode: "move" | "spell" | "direct" | "idle";
  /** Luchador vivo y visible en la casilla del toque (`null` si no hay o fuera del mapa). */
  fighterAt: number | null;
  /** La casilla admite vista previa: del alcance de movimiento (`move`) o del hechizo (`spell`). */
  previewable: boolean;
}

export type AimEvent =
  /** Toque en una casilla; `cell: null` fuera del mapa. */
  | { type: "tap"; cell: number | null }
  /** Botón «Ir» o «Lanzar» de la tarjeta. */
  | { type: "confirm" }
  /** ✕ de la tarjeta. */
  | { type: "cancel" }
  /** Cambió el modo (otro hechizo, fin del turno, otra pelea): se olvida la vista previa. */
  | { type: "reset" };

export type AimEffect =
  /** Mover o lanzar en la casilla (lo que hace el clic del ratón). */
  | { type: "commit"; cell: number }
  /** El toque es un clic sin vista previa (colocación, bandera, turno ajeno). */
  | { type: "direct"; cell: number }
  /** Salir del hechizo o del arma (vuelta a `move`). */
  | { type: "cancelMode" };

export interface AimStep {
  state: AimState;
  effect: AimEffect | null;
}

const none = (effect: AimEffect | null = null): AimStep => ({
  state: NO_AIM,
  effect,
});

export function stepTouchAim(
  state: AimState,
  event: AimEvent,
  ctx: AimContext,
): AimStep {
  const targeting = ctx.mode === "spell";
  switch (event.type) {
    case "reset":
      return none();
    case "cancel":
      return none(targeting ? { type: "cancelMode" } : null);
    case "confirm":
      return state.kind === "cell"
        ? none({ type: "commit", cell: state.cell })
        : { state, effect: null };
    case "tap":
      break;
  }
  const cell = event.cell;
  if (ctx.mode === "direct") {
    return cell === null ? none() : none({ type: "direct", cell });
  }
  if (cell === null) return none(targeting ? { type: "cancelMode" } : null);
  // Sin hechizo, un luchador enseña su ficha (el segundo toque la cierra).
  if (!targeting && ctx.fighterAt !== null) {
    return state.kind === "fighter" && state.id === ctx.fighterAt
      ? none()
      : { state: { kind: "fighter", id: ctx.fighterAt }, effect: null };
  }
  if (ctx.mode === "idle") return none({ type: "direct", cell });
  if (!ctx.previewable) return none(targeting ? { type: "cancelMode" } : null);
  if (state.kind === "cell" && state.cell === cell) {
    return none({ type: "commit", cell });
  }
  return { state: { kind: "cell", cell }, effect: null };
}
