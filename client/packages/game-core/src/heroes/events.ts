/**
 * Eventos de héroe fuera de pelea (sprint 19, T3; D §2.4): `character`, `world`, `disconnect` y
 * `prestige`. Los de pelea los añade el sprint 20. Firma congelada por T1 (`docs/heroes.md`).
 */

import type { SessionState } from "../state/types";
import type { HeroEvent } from "./types";

function prestigeOf(state: SessionState): number | null {
  const rank = state.demonis.prestige?.rank;
  return typeof rank === "number" && Number.isFinite(rank) ? rank : null;
}

/**
 * Pura, por sesión. `seq()` da la siguiente secuencia de esa sesión (estrictamente creciente,
 * I2); se llama una vez por evento devuelto. Orden de salida: `character`, `world`, `prestige`,
 * `disconnect`.
 *
 * - `character`: el personaje pasa de `null` a uno con id (tras `ASK`) o cambia su `id`.
 * - `world`: fase `world` con mapa y (entra en `world` o cambia el id del mapa).
 * - `prestige`: cuando cambia `demonis.prestige?.rank` (`ZPR|S`, sprint 28); dato `prestige = rank`.
 * - `disconnect`: la fase pasa a `closed`.
 */
export function deriveHeroEvents(
  prev: SessionState,
  next: SessionState,
  seq: () => number,
): HeroEvent[] {
  const events: HeroEvent[] = [];
  const character = next.character;
  const mapId = next.map === null ? "" : String(next.map.id);
  const prestige = prestigeOf(next);

  if (character !== null && prev.character?.id !== character.id) {
    events.push({
      type: "character",
      sequence: seq(),
      characterId: String(character.id),
      name: character.name,
      classId: character.classId < 0 ? null : character.classId,
      level: character.level,
      ...(prestige === null ? {} : { prestige }),
      portraitId: null,
      map: mapId,
    });
  }

  if (
    next.phase === "world" &&
    next.map !== null &&
    (prev.phase !== "world" || prev.map?.id !== next.map.id)
  ) {
    events.push({ type: "world", sequence: seq(), map: mapId });
  }

  if (
    character !== null &&
    prestige !== null &&
    prestige !== prestigeOf(prev)
  ) {
    events.push({
      type: "prestige",
      sequence: seq(),
      characterId: String(character.id),
      prestige,
    });
  }

  if (next.phase === "closed" && prev.phase !== "closed") {
    events.push({ type: "disconnect", sequence: seq() });
  }
  return events;
}
