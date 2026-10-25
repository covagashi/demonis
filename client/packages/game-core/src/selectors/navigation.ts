/**
 * Selectores de navegación para el mundo (sprint 29 T3): barras de borde y logo de archimonstruo.
 * Los consume el renderer a través de `WorldModel` (`edges`, `markers`, sprint 29 T8).
 */

import type { EdgeExit } from "@dc/protocol";

import type { SessionState } from "../state/types";

const NO_EDGES: readonly EdgeExit[] = Object.freeze([]);
const NO_MARKERS: readonly number[] = Object.freeze([]);

/**
 * Salidas de borde del mapa actual (`{ dir, cell }[]`, una por celda; la dirección puede
 * repetirse). Vacío en pelea (también de espectador), sin `YEM` o si el `YEM` no es del mapa actual.
 */
export function selectEdgeOverlay(state: SessionState): readonly EdgeExit[] {
  const edges = state.demonis.edges;
  if (state.fight !== null || edges === null) return NO_EDGES;
  if (state.map?.id !== edges.mapId) return NO_EDGES;
  return edges.exits;
}

/**
 * Ids de actor (grupos de monstruos) presentes en el mapa y marcados por `YAM`, de menor a mayor.
 * Vacío en pelea.
 */
export function selectArchimonsterMarkers(
  state: SessionState,
): readonly number[] {
  const marked = state.demonis.archimonsters;
  if (state.fight !== null || marked.size === 0) return NO_MARKERS;
  const ids: number[] = [];
  for (const id of marked) {
    if (state.actors.get(id)?.kind === "monsterGroup") ids.push(id);
  }
  ids.sort((a, b) => a - b);
  return ids.length === 0 ? NO_MARKERS : ids;
}
