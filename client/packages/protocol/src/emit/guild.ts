import { wireInt } from "./numbers";

/**
 * Emisores de gremio (sprint 23 T5). Fuentes relativas a `02-game/src/`
 * (`game/GameClient.java:7623`, `parseGuildPacket`). Números en decimal; la validación de
 * derechos es de las intenciones de game-core.
 */

/** Sección de `gI<c>` (`game/GameClient.java:8025-8059`). */
export type GuildInfoSection = "G" | "M" | "B" | "F" | "H" | "T" | "I";

/** Mejora de `gB<c>` (`game/GameClient.java:7670-7730`). */
export type GuildBoostKey = "p" | "x" | "o" | "k";

export interface CreateGuildArgs {
  background: number;
  backgroundColor: number;
  symbol: number;
  symbolColor: number;
  name: string;
}

export interface GuildOut {
  /** `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (`game/GameClient.java:7733`). */
  create(args: CreateGuildArgs): string;
  /** `gV` (`game/GameClient.java:8322`). */
  closeCreate(): string;
  /** `gIG`, `gIM`, `gIB`, `gIF`, `gIH`, `gIT` o `gII` (`game/GameClient.java:8025-8059`). */
  info(section: GuildInfoSection): string;
  /** `gJR<nombre>` (`game/GameClient.java:8060-8093`). */
  invite(name: string): string;
  /** `gJK<id del invitador>` (`game/GameClient.java:8107-8125`). */
  accept(inviterId: number): string;
  /** `gJE<id del invitador>` (`game/GameClient.java:8100-8106`). */
  refuse(inviterId: number): string;
  /** `gK<nombre>`; con el nombre propio es salir (`game/GameClient.java:8130`). */
  kick(name: string): string;
  /** `gP<id>|<rango>|<%xp>|<derechos decimal>` (`game/GameClient.java:8203`). */
  profile(id: number, rank: number, xpPercent: number, rights: number): string;
  /** `gEN<texto>` (`game/GameClient.java:7991-8022`). */
  editNote(text: string): string;
  /** `gEI<texto>` (`game/GameClient.java:7991-8022`). */
  editAnnounce(text: string): string;
  /** `gB<p|x|o|k>` (`game/GameClient.java:7670`). */
  boost(key: GuildBoostKey): string;
  /** `gb<hechizo>` (`game/GameClient.java:7700-7730`). */
  boostSpell(spellId: number): string;
  /** `gH`: colocar un recaudador (`game/GameClient.java:7906`). */
  placeCollector(): string;
}

export const guild: GuildOut = Object.freeze({
  create: (a: CreateGuildArgs) =>
    `gC${wireInt(a.background, "gC.background")}|${wireInt(a.backgroundColor, "gC.backgroundColor")}|${wireInt(a.symbol, "gC.symbol")}|${wireInt(a.symbolColor, "gC.symbolColor")}|${a.name}`,
  closeCreate: () => "gV",
  info: (section: GuildInfoSection) => `gI${section}`,
  invite: (name: string) => `gJR${name}`,
  accept: (inviterId: number) => `gJK${wireInt(inviterId, "gJK.id")}`,
  refuse: (inviterId: number) => `gJE${wireInt(inviterId, "gJE.id")}`,
  kick: (name: string) => `gK${name}`,
  profile: (id: number, rank: number, xpPercent: number, rights: number) =>
    `gP${wireInt(id, "gP.id")}|${wireInt(rank, "gP.rank")}|${wireInt(xpPercent, "gP.xpPercent")}|${wireInt(rights, "gP.rights")}`,
  editNote: (text: string) => `gEN${text}`,
  editAnnounce: (text: string) => `gEI${text}`,
  boost: (key: GuildBoostKey) => `gB${key}`,
  boostSpell: (spellId: number) => `gb${wireInt(spellId, "gb.spellId")}`,
  placeCollector: () => "gH",
});
