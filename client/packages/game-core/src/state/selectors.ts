/** Selectores puros sobre `SessionState`. */

import { RESTRICTION_ALL_DIRECTIONS } from "../rules/constants";
import type { MapGridData, MapHeader, SessionState } from "./types";

/** El mapa con su rejilla, o `null` si aún no llegó el `GDM` completo (o falló). */
export function selectMapGrid(
  state: SessionState,
): (MapHeader & MapGridData) | null {
  const map = state.map;
  return map !== null && "cells" in map ? map : null;
}

/**
 * `(restrictions & 0x2000) != 0`: fuera de pelea el A* usa 8 direcciones solo si es cierto
 * (VERIFICADO-CLIENTE `dofus/datacenter/LocalPlayer.as:739-742`).
 */
export function selectCanMoveAllDirections(state: SessionState): boolean {
  return (
    state.character !== null &&
    (state.character.restrictions & RESTRICTION_ALL_DIRECTIONS) !== 0
  );
}
