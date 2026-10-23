/**
 * Derechos de gremio (sprint 23 T5). Tabla de bits `G_*` de `kernel/Constant.java:602-618`
 * (en `02-game/src`, 1.8.102) y la regla de `GuildMember.canDo` (`guild/GuildMember.java:108-112`):
 * con `rights == 1` (líder) se puede todo; si no, el derecho es el bit correspondiente
 * (`parseIntToRight`, `GuildMember.java:143-152`).
 */

export const GUILD_RIGHTS = Object.freeze({
  /** `Constant.java:603`: gestionar las mejoras. */
  BOOST: 2,
  /** `Constant.java:604`: gestionar los derechos. */
  RIGHT: 4,
  /** `Constant.java:605`: invitar a nuevos miembros. */
  INVITE: 8,
  /** `Constant.java:606`: expulsar. */
  BAN: 16,
  /** `Constant.java:607`: gestionar el reparto de XP de todos. */
  ALLXP: 32,
  /** `Constant.java:609`: gestionar los rangos. */
  RANK: 64,
  /** `Constant.java:610`: colocar un recaudador. */
  POSPERCO: 128,
  /** `Constant.java:608`: gestionar el reparto de XP propio. */
  HISXP: 256,
  /** `Constant.java:611`: recoger de los recaudadores. */
  COLLPERCO: 512,
  /** `Constant.java:612`: usar los cercados. */
  USEENCLOS: 4096,
  /** `Constant.java:613`: acondicionar los cercados. */
  AMENCLOS: 8192,
  /** `Constant.java:614`: gestionar las monturas de otros miembros. */
  OTHDINDE: 16384,
  /** `Constant.java:615`: prioridad para defender recaudadores. */
  DEFEND_TAX_PRIORITY: 32768,
  /** `Constant.java:616`: recoger sus propios recaudadores. */
  COLLECT_OWN: 65536,
  /** `Constant.java:617`: editar la nota del gremio. */
  EDIT_NOTES: 131072,
  /** `Constant.java:618`: editar el anuncio del gremio. */
  EDIT_INFOS: 262144,
});

export type GuildRightName = keyof typeof GUILD_RIGHTS;

/** Derechos del líder: el valor `1` los concede todos. */
export const GUILD_LEADER_RIGHTS = 1;

/**
 * `GuildMember.canDo` (`GuildMember.java:108-112`): `rights == 1` lo puede todo; si no, hace
 * falta el bit `flag` en `rights`.
 */
export function can(rights: number, flag: number): boolean {
  if (rights === GUILD_LEADER_RIGHTS) return true;
  return (rights & flag) === flag;
}
