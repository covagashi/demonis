/**
 * Validadores de `heroes.roster`, `heroes.preferences` y `heroes.controls` y adaptador del
 * almacén (sprint 19, T4; D §2.7). Firmas congeladas por T1 (`docs/heroes.md`).
 */

import type {
  HeroesControls,
  HeroesPreferences,
  HeroesRoster,
  HeroesSnapshot,
  HeroesStore,
  HeroesStoreBackend,
  ParseResult,
} from "./types";

/** Roster vacío (valor por defecto de `heroes.roster`). */
export const EMPTY_HEROES_ROSTER: HeroesRoster = Object.freeze({
  version: 1,
  schemaRevision: 2,
  slots: Object.freeze([]),
  compositions: Object.freeze([]),
});

/** Valor por defecto de `heroes.preferences`. */
export const DEFAULT_HEROES_PREFERENCES: HeroesPreferences = Object.freeze({
  version: 1,
  selected: Object.freeze([]),
  master: null,
  groups: Object.freeze([]),
  loot: true,
  follow: Object.freeze({
    enabled: true,
    resume: true,
    formation: "compact",
    graphics: "complete",
    members: Object.freeze([]),
  }),
});

/** `undefined` (sin guardar) da el roster vacío; slots con clave inválida se ignoran. */
export function parseRoster(_raw: unknown): ParseResult<HeroesRoster> {
  throw new Error("not implemented");
}

/**
 * Valida `input` como `Composition` y la guarda en `roster` (sustituye la del mismo nombre;
 * como mucho 20; la principal tiene que estar incluida).
 */
export function putComposition(
  _roster: HeroesRoster,
  _input: unknown,
): ParseResult<HeroesRoster> {
  throw new Error("not implemented");
}

/** Quita la composición `name` (recortado); sin ella, devuelve `roster` tal cual. */
export function deleteComposition(
  _roster: HeroesRoster,
  _name: string,
): HeroesRoster {
  throw new Error("not implemented");
}

/**
 * Pone en `roster` un hueco por cada fila del gestor (en orden de hueco), con `label` = nombre
 * del personaje si lo tiene y conservando `serverId`/`characterId` guardados. No borra huecos:
 * solo `remove` olvida uno (lo hace quien llama, filtrando `slots`).
 */
export function rosterWithSessions(
  _roster: HeroesRoster,
  _snapshot: HeroesSnapshot,
): HeroesRoster {
  throw new Error("not implemented");
}

/** `undefined` da `DEFAULT_HEROES_PREFERENCES`. */
export function parsePreferences(
  _raw: unknown,
): ParseResult<HeroesPreferences> {
  throw new Error("not implemented");
}

/** `undefined` da `DEFAULT_HEROES_CONTROLS`; si no, `cleanControls(raw)`. */
export function parseControls(_raw: unknown): ParseResult<HeroesControls> {
  throw new Error("not implemented");
}

/** Carga y guarda las claves del módulo en `window.dc.store` (C2). */
export function heroesStore(_store: HeroesStoreBackend): HeroesStore {
  throw new Error("not implemented");
}
