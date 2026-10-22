/**
 * Seguimiento a pie del maestro efectivo (sprint 20, T8; `Demonis/03-retro/heroes/world-follow.cjs`).
 * Firma congelada por T1 (`docs/heroes.md` §11). Cada seguidor manda su propio `GA001` (I8); un
 * rechazo o un resultado incierto suspende y no se repite (I9).
 */

import type { WorldFollow, WorldFollowOptions } from "./types";

export function createWorldFollow(_options: WorldFollowOptions): WorldFollow {
  throw new Error("not implemented");
}
