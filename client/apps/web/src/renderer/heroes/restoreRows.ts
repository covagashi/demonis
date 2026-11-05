/**
 * Filas guardadas del roster como filas desconectadas del gestor (sprint 19, integración del panel;
 * `docs/heroes.md` §9.4). `manager.add(label)` toma la primera `hN` libre, pero el perfil de cada
 * hueco es fijo (`HERO_PROFILE_KEYS`, C1) y los secretos van por perfil: para que `secondary-4`
 * vuelva a `h4` aunque `h3` no esté guardada, se añaden filas de relleno en los huecos libres
 * anteriores y se quitan al final. Ninguna fila se conecta (`add` nunca abre nada).
 */

import {
  HERO_PROFILE_KEYS,
  HERO_SESSION_IDS,
  type HeroesManager,
  type RosterSlot,
  type SessionId,
} from "@dc/game-core";

/** Etiqueta de las filas de relleno (se quitan antes de volver). */
const FILLER = "-";

/**
 * Crea, sin conectar, las filas de los perfiles `profileKeys` que aún no están en el gestor, cada
 * una en su hueco y con la etiqueta guardada en `slots` (si no hay, `fallbackLabel(profileKey)`).
 * La principal no se toca (existe siempre). Requiere el modo Héroes activo; si no, no hace nada.
 * Devuelve los ids creados, en orden de hueco.
 */
export function restoreRows(
  manager: HeroesManager,
  slots: readonly RosterSlot[],
  profileKeys: readonly string[] = slots.map((s) => s.profileKey),
  fallbackLabel: (profileKey: string) => string = (key) => key,
): SessionId[] {
  if (!manager.enabled) return [];
  const present = new Set(manager.snapshot().sessions.map((r) => r.id));
  const wanted = new Map<SessionId, string>();
  for (const key of profileKeys) {
    const id = HERO_SESSION_IDS.find((sid) => HERO_PROFILE_KEYS[sid] === key);
    if (id === undefined || present.has(id) || id === HERO_SESSION_IDS[0])
      continue;
    const label = slots.find((s) => s.profileKey === key)?.label ?? "";
    wanted.set(id, label === "" ? fallbackLabel(key) : label);
  }
  if (wanted.size === 0) return [];
  const last = Math.max(
    ...[...wanted.keys()].map((id) => HERO_SESSION_IDS.indexOf(id)),
  );
  const created: SessionId[] = [];
  const fillers: SessionId[] = [];
  for (const id of HERO_SESSION_IDS.slice(0, last + 1)) {
    if (present.has(id)) continue;
    const label = wanted.get(id);
    const got = manager.add(label ?? FILLER);
    // `add` toma la primera libre: en orden de hueco, coincide con `id`.
    if (label === undefined) fillers.push(got);
    else created.push(got);
  }
  for (const id of fillers) manager.remove(id);
  return created;
}
