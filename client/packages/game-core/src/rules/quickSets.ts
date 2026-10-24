/**
 * Validación local de los equipamientos rápidos (sprint 28 T3). Fuentes relativas a `02-game/src`:
 * `game/GameClient.java:1362-1394` y `:8512-8577` (`x*`), bloqueo del mapa 12277 y de Gladiatrool
 * `:1311-1314`, mapas de Gladiatrool `kernel/Constant.java:4595-4610`.
 */

import type { SessionState } from "../state/types";

export const QUICK_SET_COUNT = 10;
export const QUICK_SET_ICON_MAX = 30;
export const QUICK_SET_NAME_MIN = 3;
export const QUICK_SET_NAME_MAX = 20;
/** Mapa donde el servidor rechaza `xL` (`GameClient.java:1311-1314`). */
export const QUICK_SET_BLOCKED_MAP = 12277;
/** Mapas de Gladiatrool (`kernel/Constant.java:4595-4610`). */
export const GLADIATROOL_MAPS: readonly number[] = Object.freeze([
  15000, 15008, 15016, 15024, 15032, 15040, 15048, 15056, 15064, 15072,
]);

export type QuickSetBlock =
  | "fight"
  | "exchange"
  | "dead"
  | "gladiatrool"
  | "map12277";

// El servidor rechaza `\r \n \0 * < >`; `|` rompería el paquete `xE<n>|<icono>|<nombre>`.
const FORBIDDEN_NAME = /[\r\n\0*<>|]/;

/** Nombre recortado si vale (3 a 20 caracteres sin `\r \n \0 * < > |`), o `null`. */
export function validateQuickSetName(name: string): string | null {
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  if (
    trimmed.length < QUICK_SET_NAME_MIN ||
    trimmed.length > QUICK_SET_NAME_MAX ||
    FORBIDDEN_NAME.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

/** Icono entero de 1 a 30. */
export function validateIcon(icon: number): boolean {
  return (
    typeof icon === "number" &&
    Number.isSafeInteger(icon) &&
    icon >= 1 &&
    icon <= QUICK_SET_ICON_MAX
  );
}

/** Hueco entero de 0 a 9. */
export function validateQuickSetIndex(index: number): boolean {
  return (
    typeof index === "number" &&
    Number.isSafeInteger(index) &&
    index >= 0 &&
    index < QUICK_SET_COUNT
  );
}

/**
 * Motivo por el que el personaje no puede equipar un conjunto ahora, o `null`. «Muerto» se
 * aproxima con energía 0 (el cliente no guarda otro indicador de fantasma en el mundo).
 */
export function quickSetBlocked(state: SessionState): QuickSetBlock | null {
  if (state.fight !== null) return "fight";
  if (state.exchange !== null) return "exchange";
  if (
    state.stats !== null &&
    state.stats.energy.max > 0 &&
    state.stats.energy.current <= 0
  ) {
    return "dead";
  }
  const mapId = state.map?.id;
  if (mapId !== undefined) {
    if (GLADIATROOL_MAPS.includes(mapId)) return "gladiatrool";
    if (mapId === QUICK_SET_BLOCKED_MAP) return "map12277";
  }
  return null;
}
