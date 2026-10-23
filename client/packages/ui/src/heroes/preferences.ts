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

/** La fila está en `follow.members` con `enabled` (casilla «Sigue» de la tarjeta, sprint 20). */
export function isFollowMember(
  preferences: HeroesPreferences,
  row: HeroRow,
): boolean {
  const ref = heroRef(row);
  return (
    ref !== null &&
    preferences.follow.members.some((m) => m.enabled && sameRef(m, ref))
  );
}

/**
 * Marca o desmarca la fila en `follow.members` (como mucho `HEROES_LIMITS.followMembers`). Un
 * miembro que ya estaba conserva su sitio y solo cambia `enabled`.
 */
export function withFollowMember(
  preferences: HeroesPreferences,
  row: HeroRow,
  enabled: boolean,
): HeroesPreferences {
  const ref = heroRef(row);
  if (ref === null) return preferences;
  const { members } = preferences.follow;
  const index = members.findIndex((m) => sameRef(m, ref));
  if (index >= 0) {
    if (members[index]?.enabled === enabled) return preferences;
    return {
      ...preferences,
      follow: {
        ...preferences.follow,
        members: members.map((m, i) => (i === index ? { ...m, enabled } : m)),
      },
    };
  }
  if (!enabled || members.length >= HEROES_LIMITS.followMembers) {
    return preferences;
  }
  return {
    ...preferences,
    follow: {
      ...preferences.follow,
      members: [...members, { ...ref, enabled: true }],
    },
  };
}
