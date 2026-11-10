/**
 * Estado de la UI de pelea compartido por la entrada del mundo (`WorldInput`, sprint 18 T5) y los
 * componentes del HUD (`ActiveFightHud`, `ActiveBanner`): el modo de interacción, el luchador bajo
 * el ratón y el coste en PM del camino. No es estado del juego (`docs/fight-ui.md` §2): vive en la
 * app, es de la sesión activa y se recalcula desde el estado al cambiar de héroe (V2).
 *
 * Las órdenes de la UI (elegir hechizo, arma, cancelar, pasar turno) las atiende quien haya
 * registrado sus manejadores (`WorldInput`); sin él no hacen nada.
 */

import { useSyncExternalStore } from "react";

export type FightInputMode =
  | { kind: "placement" }
  | { kind: "move" }
  | { kind: "spell"; spellId: number }
  | { kind: "weapon" }
  /** Enseñar una celda al equipo (`Gf`, sprint 50 H43; `GameManager.switchToFlagSet`). */
  | { kind: "flag" }
  | { kind: "idle" };

export interface FightUiState {
  /** Sesión a la que se refiere el resto; `null` sin pelea. */
  sessionId: string | null;
  mode: FightInputMode;
  /** Luchador bajo el ratón y dónde (px CSS relativos al lienzo). */
  hover: { actorId: number; screen: { x: number; y: number } } | null;
  /** PM del camino bajo el ratón en modo `move`; `null` si no hay camino. */
  pathCost: number | null;
}

/** Órdenes de la UI que atiende la entrada del mundo. */
export interface FightUiCommands {
  /** Clic en un hueco de hechizo (o atajo): entra en `spell` o, con `self`, lanza en la celda propia. */
  selectSpell(spellId: number, self: boolean): void;
  /** Botón «Arma»: entra en `weapon` o vuelve a `move`. */
  toggleWeapon(): void;
  /** «Pasar turno». */
  passTurn(): void;
  /** Botón de la bandera o atajo `showCell`: entra en `flag` o sale de él. */
  showCell(): void;
  /**
   * Clic en la línea de turnos (sprint 50, H42; `TimelineItem.onRelease`): con un hechizo o el arma
   * elegidos, apunta a la celda del luchador y devuelve `true`; si no, `false`.
   */
  targetFighter(id: number): boolean;
  /** Centra la cámara en el luchador (sprint 50, H42). */
  focusFighter(id: number): void;
  /** Ratón sobre la línea de turnos: ficha del luchador junto a él (`TimelineItem.onRollOver`). */
  hoverFighter(id: number | null): void;
}

const IDLE: FightUiState = {
  sessionId: null,
  mode: { kind: "idle" },
  hover: null,
  pathCost: null,
};

let current: FightUiState = IDLE;
let commands: FightUiCommands | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Cambia campos del estado; solo avisa si algo cambió (por identidad). */
export function patchFightUi(patch: Partial<FightUiState>): void {
  let changed = false;
  for (const key of Object.keys(patch) as (keyof FightUiState)[]) {
    if (!Object.is(current[key], patch[key])) changed = true;
  }
  if (!changed) return;
  current = { ...current, ...patch };
  emit();
}

export function resetFightUi(): void {
  if (current === IDLE) return;
  current = IDLE;
  emit();
}

/** Registra los manejadores de las órdenes; devuelve la baja (solo si siguen siendo los suyos). */
export function registerFightCommands(next: FightUiCommands): () => void {
  commands = next;
  return () => {
    if (commands === next) commands = null;
  };
}

export const fightCommands: FightUiCommands = {
  selectSpell: (spellId, self) => commands?.selectSpell(spellId, self),
  toggleWeapon: () => commands?.toggleWeapon(),
  passTurn: () => commands?.passTurn(),
  showCell: () => commands?.showCell(),
  targetFighter: (id) => commands?.targetFighter(id) ?? false,
  focusFighter: (id) => commands?.focusFighter(id),
  hoverFighter: (id) => commands?.hoverFighter(id),
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFightUi(): FightUiState {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
}
