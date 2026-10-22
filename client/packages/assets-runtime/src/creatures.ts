/**
 * Regla del modo Criaturas de Demonis (sprint 18, T3; VERIFICADO-CLIENTE
 * `scripts/frame_1/DoAction_34.as:600-790`). Pura. Firma congelada por T1 (`CreatureResolver` de
 * C7): el origen (`CreatureSource`) lo calcula `selectWorldModel` en `game-core`, que ya sabe qué
 * luchadores son invocaciones; aquí solo se traduce a sprite:
 *
 * - `character` de clase 1 a 12: `{ kind: "sprite", gfx: clase*10 + 2 }`;
 * - `character` de clase 21 a 27: `{ kind: "creature", gfx }` con la tabla del sprint;
 * - `monster`: `{ kind: "creature", gfx: 1748 }` si la plantilla es de jefe, si no `1747`;
 * - `none` y clases desconocidas: `null` (sin cambio).
 *
 * Stub de T1: devuelve `null` (el modo Criaturas no cambia nada) hasta T3.
 */

import type { CreatureSource, CreatureSprite } from "@dc/game-core";

export function creatureFor(_source: CreatureSource): CreatureSprite | null {
  return null;
}
