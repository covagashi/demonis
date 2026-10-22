/**
 * Cliente `YHT` de una conexión (sprint 20, T3). Firma congelada por T1 (`docs/heroes.md` §11).
 * `seq` crece desde 1 solo en acciones y es por conexión (`HeroTeamActions.java:62`); `read`
 * respeta 400 ms (`HeroTeamProtocol.java:35`); 16 pendientes como mucho; 10 s sin respuesta =
 * `uncertain` sin reenvío (I9). Todo sale por `options.session` (I8).
 */

import type { TeamClient, TeamClientOptions } from "./types";

export function createTeamClient(_options: TeamClientOptions): TeamClient {
  throw new Error("not implemented");
}
