/**
 * Atajos de Héroes (sprint 19, T4; D §2.5, `comfort-settings.cjs`): validación, coincidencia y
 * selección de destino. Sin DOM: la pulsación llega como `ShortcutKey`. Firmas congeladas por T1
 * (`docs/heroes.md`).
 */

import type {
  HeroesControls,
  HeroesPreferences,
  HeroesSnapshot,
  ParseResult,
  SessionId,
  ShortcutAction,
  ShortcutKey,
} from "./types";

/** `Alt+Right`, `Alt+Left`, `Alt+Up`, `Alt+Down`, `Alt+1` … `Alt+8`, retrato con `Ctrl`. */
export const DEFAULT_HEROES_CONTROLS: HeroesControls = Object.freeze({
  next: "Alt+Right",
  previous: "Alt+Left",
  last: "Alt+Up",
  leader: "Alt+Down",
  portraitModifier: "Ctrl",
  slots: Object.freeze([
    "Alt+1",
    "Alt+2",
    "Alt+3",
    "Alt+4",
    "Alt+5",
    "Alt+6",
    "Alt+7",
    "Alt+8",
  ]),
});

/**
 * Reglas exactas de «Atajos»: formato, sin modificadores repetidos, sin duplicados por forma
 * canónica (con `alt+h` ocupado), 8 huecos, `portraitModifier` válido y `last`/`leader` vacíos si
 * no vienen y su valor por defecto ya está ocupado. Mensajes de error en español.
 */
export function cleanControls(_input: unknown): ParseResult<HeroesControls> {
  throw new Error("not implemented");
}

/**
 * Acción del atajo que coincide con `key` (tecla por `code`/`keyCode` y los tres modificadores
 * exactos), probando `last`, `leader`, `next`, `previous` y los huecos; el hueco va de 1 a 8.
 * `null` si no es de Héroes (la tecla sigue al juego).
 */
export function matchShortcut(
  _controls: HeroesControls,
  _key: ShortcutKey,
): ShortcutAction | null {
  throw new Error("not implemented");
}

/**
 * Siguiente (`offset = 1`) o anterior (`-1`) sesión enlazada y no desconectada, en orden de hueco
 * y de forma circular desde `activeId`.
 */
export function cycle(
  _snapshot: HeroesSnapshot,
  _offset: 1 | -1,
): SessionId | null {
  throw new Error("not implemented");
}

/** Sesión del hueco `slot` (1..8) si está enlazada y no desconectada. */
export function selectSlot(
  _snapshot: HeroesSnapshot,
  _slot: number,
): SessionId | null {
  throw new Error("not implemented");
}

/** `lastConsultedId` si sigue enlazada y no desconectada. */
export function selectLast(_snapshot: HeroesSnapshot): SessionId | null {
  throw new Error("not implemented");
}

/**
 * Maestro confirmado (sprint 20), si no el previsto de `prefs.master` (por perfil y personaje),
 * si no la principal; siempre que esté enlazada y no desconectada.
 */
export function selectLeader(
  _snapshot: HeroesSnapshot,
  _prefs: HeroesPreferences,
  _confirmedMasterId?: SessionId | null,
): SessionId | null {
  throw new Error("not implemented");
}
