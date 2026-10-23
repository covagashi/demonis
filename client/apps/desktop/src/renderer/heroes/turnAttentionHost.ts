/**
 * Aviso de turno en la ventana (sprint 20, T5): aplica `turnAttention` de game-core con
 * `window.dc.window.setTitle` y `flashFrame`. Lee el gestor (`state === "turnActive"` = la sesión
 * a la que le toca) y el foco de la ventana (`isFocused` más los eventos `focus`/`blur`).
 */

import {
  type HeroesManager,
  type HeroesSnapshot,
  turnAttention,
} from "@dc/game-core";

export interface WindowApi {
  setTitle(title: string): void;
  flashFrame(on: boolean): void;
  isFocused(): boolean;
}

export interface FocusSource {
  addEventListener(type: "focus" | "blur", cb: () => void): void;
  removeEventListener(type: "focus" | "blur", cb: () => void): void;
}

function playingName(snapshot: HeroesSnapshot): string | null {
  const row = snapshot.sessions.find((r) => r.state === "turnActive");
  if (row === undefined) return null;
  return row.character?.name ?? row.label;
}

/** Devuelve la baja. Al darse de baja deja el título y el parpadeo como estaban por defecto. */
export function installTurnAttention(opts: {
  readonly manager: HeroesManager;
  readonly win: WindowApi;
  readonly focus: FocusSource;
}): () => void {
  const { manager, win, focus } = opts;
  let lastName: string | null = null;
  let hadTurn = false;
  let lastTitle: string | null = null;
  let lastFlash = false;

  const apply = (): void => {
    const name = playingName(manager.snapshot());
    const notice =
      name !== null ? "turn-active" : hadTurn ? "turn-end" : (null as null);
    hadTurn = name !== null;
    if (name !== null) lastName = name;
    const result = turnAttention({
      notice,
      focused: win.isFocused(),
      name: name ?? lastName ?? "",
    });
    if (result.title !== null && result.title !== lastTitle) {
      lastTitle = result.title;
      win.setTitle(result.title);
    }
    if (result.flash !== lastFlash) {
      lastFlash = result.flash;
      win.flashFrame(result.flash);
    }
  };

  const off = manager.on("change", apply);
  focus.addEventListener("focus", apply);
  focus.addEventListener("blur", apply);
  return () => {
    off();
    focus.removeEventListener("focus", apply);
    focus.removeEventListener("blur", apply);
    if (lastFlash) win.flashFrame(false);
  };
}
