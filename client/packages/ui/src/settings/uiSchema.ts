/**
 * Esquema de UI de los ajustes (sprint 30, T6a): qué filas de `SettingsV1` no se enseñan en la
 * ventana «Opciones» porque su consumidor no existe todavía en el cliente (no se inventa la
 * función; ver `docs/backlog.md`). La ventana (T7) filtra con esta lista; el valor sigue en el
 * almacén y en `parseSettings`, así que activar la fila más adelante no migra nada.
 */

import type { SettingPath } from "@dc/game-core";

export const HIDDEN_SETTINGS: readonly SettingPath[] = [
  // Sprint 51 (H46, decisión 51-1): el filtro de palabras existe (`censorText`), pero, como en el
  // Flash, solo actúa si el lang lo activa (`CENSORSHIP_ENABLE_INPUT`), y el español no: en el
  // juego en español la casilla no haría nada. En francés filtra con el valor por defecto.
  "chat.censorship",
];
