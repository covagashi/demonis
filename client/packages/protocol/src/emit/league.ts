import type { GhostProfile, LeagueScope } from "../packets/demonis/league";
import { wireInt } from "./numbers";

/**
 * Emisores del Kolizeum con fantasmas y la liga (sprints 44 y 45). Paquetes propios de Pippop:
 * la fuente es `docs/pvp-fantasma.md`, «Protocolo» (cliente a servidor), no Java de Demonis.
 */
export interface LeagueOut {
  /** `YKZ|I`: pide el estado; el servidor contesta `R`, `C` y `S`. */
  info(): string;
  /** `YKZ|J`: entra en la cola puntuada. */
  join(): string;
  /** `YKZ|Q`: sale de la cola. */
  leave(): string;
  /**
   * `YKZ|C|<perfil>|<hechizos>`: configura el fantasma, con hasta 3 ids separados por `,`.
   * Lanza `RangeError` con un perfil desconocido o más de 3 hechizos.
   */
  configure(profile: GhostProfile, spells: readonly number[]): string;
  /**
   * `YKZ|T|<ámbito>|<filtro>|<página>`: filtro vacío en `g`, id de división en `d` y de clase en
   * `c`; página desde 0.
   */
  ranking(scope: LeagueScope, filter: number | null, page: number): string;
  /** `YKZ|P|<idPersonaje>`: perfil de un personaje de la clasificación. */
  profile(playerId: number): string;
}

const PROFILES: readonly string[] = ["a", "d", "r"];

export const league: LeagueOut = Object.freeze({
  info: () => "YKZ|I",
  join: () => "YKZ|J",
  leave: () => "YKZ|Q",
  configure: (profile: GhostProfile, spells: readonly number[]) => {
    if (!PROFILES.includes(profile)) {
      throw new RangeError(`YKZ|C.profile: perfil desconocido ${profile}`);
    }
    if (spells.length > 3) {
      throw new RangeError("YKZ|C.spells: como mucho 3 hechizos");
    }
    const ids = spells.map((id) => wireInt(id, "YKZ|C.spell")).join(",");
    return `YKZ|C|${profile}|${ids}`;
  },
  ranking: (scope: LeagueScope, filter: number | null, page: number) => {
    if ((scope === "g") !== (filter === null)) {
      throw new RangeError("YKZ|T.filter: vacio solo en el ambito general");
    }
    const f = filter === null ? "" : wireInt(filter, "YKZ|T.filter");
    return `YKZ|T|${scope}|${f}|${wireInt(page, "YKZ|T.page")}`;
  },
  profile: (playerId: number) => `YKZ|P|${wireInt(playerId, "YKZ|P.id")}`,
});
