/**
 * Atajos de Héroes (sprint 19, T6; D §2.5, `app-main.cjs:157`). Un `keydown` en fase de captura
 * sobre `window`, para que funcione con el foco en el chat y para que la tecla no llegue al juego
 * cuando es de Héroes. Si no coincide, el evento no se toca.
 */

import {
  cycle,
  type HeroesControls,
  type HeroesPreferences,
  type HeroesSnapshot,
  matchShortcut,
  type SessionId,
  type ShortcutAction,
  selectLast,
  selectLeader,
  selectSlot,
} from "@dc/game-core";
import { useEffect, useRef } from "react";

import type { HeroesSnapshotSource } from "./audioGate";

export interface HeroShortcutsOptions {
  /** Lo mínimo que se usa del `HeroesManager`. */
  readonly manager: HeroesSnapshotSource & {
    select(id: SessionId): void;
  };
  readonly controls: HeroesControls;
  readonly preferences: HeroesPreferences;
  /** Maestro confirmado (sprint 20), si lo hay. */
  readonly confirmedMasterId?: SessionId | null;
  readonly panelOpen: boolean;
  /**
   * La pestaña «Atajos» está grabando una combinación (T9): mientras tanto este listener no
   * actúa (ni `Alt+H`, ni `Esc`, ni los atajos) y la pulsación es para la grabación.
   */
  readonly suspended?: boolean;
  /** `Alt+H` (alterna) y `Esc` (solo se llama con el panel abierto). */
  readonly onTogglePanel: () => void;
  /** Foco al mundo tras un cambio de héroe. */
  readonly focusWorld: () => void;
}

/** Destino de una acción del gestor, o `null` si no hay a quién cambiar. */
export function resolveTarget(
  action: ShortcutAction,
  snapshot: HeroesSnapshot,
  preferences: HeroesPreferences,
  confirmedMasterId?: SessionId | null,
): SessionId | null {
  if (typeof action === "number") return selectSlot(snapshot, action);
  switch (action) {
    case "next":
      return cycle(snapshot, 1);
    case "previous":
      return cycle(snapshot, -1);
    case "last":
      return selectLast(snapshot);
    case "leader":
      return selectLeader(snapshot, preferences, confirmedMasterId);
  }
}

/**
 * Instala el `keydown` en captura sobre `window`; `get` se lee en cada pulsación (siempre las
 * opciones vigentes). Devuelve la función que lo desinstala.
 */
export function installHeroShortcuts(
  get: () => HeroShortcutsOptions,
  target: Window = window,
): () => void {
  const onKeyDown = (ev: KeyboardEvent) => {
    const o = get();
    if (o.suspended === true) return;
    const consume = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    const plain = !ev.ctrlKey && !ev.shiftKey && !ev.metaKey;
    if (ev.altKey && plain && ev.code === "KeyH") {
      consume();
      o.onTogglePanel();
      return;
    }
    if (o.panelOpen && ev.code === "Escape" && !ev.altKey && plain) {
      consume();
      o.onTogglePanel();
      return;
    }
    // Con el modo Héroes apagado, las teclas siguen al juego.
    const snapshot = o.manager.snapshot();
    if (!snapshot.enabled) return;
    const action = matchShortcut(o.controls, ev);
    if (action === null) return;
    consume();
    const id = resolveTarget(
      action,
      snapshot,
      o.preferences,
      o.confirmedMasterId,
    );
    if (id === null) return;
    o.manager.select(id);
    o.focusWorld();
  };
  target.addEventListener("keydown", onKeyDown, true);
  return () => target.removeEventListener("keydown", onKeyDown, true);
}

/** Hook para `HeroesHost` (T7): instala una vez y siempre usa las últimas opciones. */
export function useHeroShortcuts(options: HeroShortcutsOptions): void {
  const ref = useRef(options);
  ref.current = options;
  useEffect(() => installHeroShortcuts(() => ref.current), []);
}
