/**
 * Autocompletado de nombres en el campo del chat (sprint 51, H33), el de
 * `ConsoleUtils.autoCompletion` (`ank/utils/ConsoleUtils.as:6-96`, `Banner.doAutoComplete`): se
 * completa la última palabra con los nombres que empiezan por ella, sin distinguir mayúsculas.
 * Con uno solo se escribe entero y un espacio detrás; con varios, hasta donde coinciden, y la
 * lista sale como aviso. A diferencia del Flash, lo completado conserva las mayúsculas del nombre.
 */

import type { SessionState } from "../state/types";

export interface AutoCompleteResult {
  /** Texto nuevo del campo. */
  text: string;
  /** Un solo nombre posible (ya completo). */
  full: boolean;
  /** Nombres posibles cuando hay más de uno; vacío si no hay ninguno. */
  candidates: readonly string[];
}

export function autoCompleteName(
  input: string,
  names: Iterable<string>,
): AutoCompleteResult {
  const cut = input.lastIndexOf(" ");
  const left = input.slice(0, cut + 1);
  const word = input.slice(cut + 1).toLowerCase();
  const seen = new Set<string>();
  const matches: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (name === "" || seen.has(key) || !key.startsWith(word)) continue;
    seen.add(key);
    matches.push(name);
  }
  if (matches.length === 0) return { text: input, full: false, candidates: [] };
  const first = matches[0] as string;
  if (matches.length === 1) {
    return { text: `${left}${first} `, full: true, candidates: [] };
  }
  let n = word.length;
  while (
    n < first.length &&
    matches.every(
      (m) => m.length > n && m[n]?.toLowerCase() === first[n]?.toLowerCase(),
    )
  ) {
    n++;
  }
  const typed = input.slice(cut + 1);
  const prefix = n === word.length ? typed : first.slice(0, n);
  return {
    text: `${left}${prefix}`,
    full: false,
    candidates: [...matches].sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Nombres para el autocompletado: los del grupo, los amigos conectados, el gremio y los personajes
 * del mapa (el Flash solo usa estos últimos, `Banner.as:3014-3024`; el sprint 51 añade los demás).
 * Sin el propio personaje.
 */
export function selectChatNames(state: SessionState): string[] {
  const own = state.character?.name.toLowerCase() ?? null;
  const out: string[] = [];
  const add = (name: string | undefined): void => {
    if (name === undefined || name === "" || name.toLowerCase() === own) return;
    out.push(name);
  };
  for (const m of state.party?.members.values() ?? []) add(m.name);
  for (const f of state.social.friends.values()) if (f.online) add(f.name);
  for (const m of state.social.guild?.members?.values() ?? []) add(m.name);
  for (const a of state.actors.values()) {
    if ((a.kind === "player" || a.kind === "fighterPlayer") && "name" in a.wire)
      add(a.wire.name);
  }
  return out;
}
