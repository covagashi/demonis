/**
 * Esquema de UI de los ajustes (sprint 30, T6a): qué filas de `SettingsV1` no se enseñan en la
 * ventana «Opciones» porque su consumidor no existe todavía en el cliente (no se inventa la
 * función; ver `docs/backlog.md`). La ventana (T7) filtra con esta lista; el valor sigue en el
 * almacén y en `parseSettings`, así que activar la fila más adelante no migra nada.
 */

import type { SettingPath } from "@dc/game-core";

export const HIDDEN_SETTINGS: readonly SettingPath[] = [
  // Sprint 13: el renderer no tiene transparencia de jugadores (`OPTION_TRANSPARENCY`).
  "display.transparentPlayers",
  // Sprint 18: los efectos de combate no distinguen «sin animaciones» (`OPTION_FIGHT_ANIMATIONS`).
  "combat.fightAnimations",
  // Sprint 21: el cliente no tiene ventana de subida de nivel que ocultar.
  "combat.hideLevelPopup",
  // Sprint 16: no hay filtro de palabras ofensivas (`OPTION_CENSORSHIP_FILTER`).
  "chat.censorship",
];
