/**
 * Selección para las acciones y maestro previsto de `heroes.preferences` (sprint 19, T8). Las dos
 * se guardan por `{ profile, character }`, así que solo una fila con personaje puede marcarse.
 * Funciones puras: el panel devuelve las preferencias nuevas y quien lo monta las valida y guarda
 * con `heroesStore.savePreferences`.
 */

import {
  HEROES_LIMITS,
  type HeroesPreferences,
  type HeroRef,
  type HeroRow,
} from "@dc/game-core";

/** Referencia de preferencias de una fila, o `null` si aún no tiene personaje. */
export function heroRef(row: HeroRow): HeroRef | null {
  if (row.character === null) return null;
  return { profile: row.profileKey, character: row.character.id };
}

function sameRef(a: HeroRef, b: HeroRef): boolean {
  return a.profile === b.profile && a.character === b.character;
}

export function isSelectedForActions(
  preferences: HeroesPreferences,
  row: HeroRow,
): boolean {
  const ref = heroRef(row);
  return ref !== null && preferences.selected.some((s) => sameRef(s, ref));
}

export function isPlannedMaster(
  preferences: HeroesPreferences,
  row: HeroRow,
): boolean {
  const ref = heroRef(row);
  return (
    ref !== null &&
    preferences.master !== null &&
    sameRef(preferences.master, ref)
  );
}

/** Marca o desmarca la fila en `selected` (como mucho `HEROES_LIMITS.preferencesSelected`). */
export function withSelected(
  preferences: HeroesPreferences,
  row: HeroRow,
  checked: boolean,
): HeroesPreferences {
  const ref = heroRef(row);
  if (ref === null) return preferences;
  const rest = preferences.selected.filter((s) => !sameRef(s, ref));
  if (!checked) {
    return rest.length === preferences.selected.length
      ? preferences
      : { ...preferences, selected: rest };
  }
  if (rest.length !== preferences.selected.length) return preferences;
  if (rest.length >= HEROES_LIMITS.preferencesSelected) return preferences;
  return { ...preferences, selected: [...rest, ref] };
}

/** Pone la fila como maestro previsto o, si ya lo era, lo quita. */
export function withToggledMaster(
  preferences: HeroesPreferences,
  row: HeroRow,
): HeroesPreferences {
  const ref = heroRef(row);
  if (ref === null) return preferences;
  return {
    ...preferences,
    master: isPlannedMaster(preferences, row) ? null : ref,
  };
}
