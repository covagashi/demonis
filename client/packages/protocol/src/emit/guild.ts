import { wireInt } from "./numbers";

/**
 * Emisores de gremio (sprint 23 T5). Fuentes relativas a `02-game/src/`
 * (`game/GameClient.java:7643`, `parseGuildPacket`). Números en decimal; la validación de
 * derechos es de las intenciones de game-core.
 */

/** Sección de `gI<c>` (`game/GameClient.java:8045-8079`). */
export type GuildInfoSection = "G" | "M" | "B" | "F" | "H" | "T" | "I";

/** Mejora de `gB<c>` (`game/GameClient.java:7690-7750`). */
export type GuildBoostKey = "p" | "x" | "o" | "k";

export interface CreateGuildArgs {
  background: number;
  backgroundColor: number;
  symbol: number;
  symbolColor: number;
  name: string;
}

export interface GuildOut {
  /** `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (`game/GameClient.java:7753`). */
  create(args: CreateGuildArgs): string;
  /** `gV` (`game/GameClient.java:8342`). */
  closeCreate(): string;
  /** `gIG`, `gIM`, `gIB`, `gIF`, `gIH`, `gIT` o `gII` (`game/GameClient.java:8045-8079`). */
  info(section: GuildInfoSection): string;
  /** `gJR<nombre>` (`game/GameClient.java:8080-8113`). */
  invite(name: string): string;
  /** `gJK<id del invitador>` (`game/GameClient.java:8127-8145`). */
  accept(inviterId: number): string;
  /** `gJE<id del invitador>` (`game/GameClient.java:8120-8126`). */
  refuse(inviterId: number): string;
  /** `gK<nombre>`; con el nombre propio es salir (`game/GameClient.java:8150`). */
  kick(name: string): string;
  /** `gP<id>|<rango>|<%xp>|<derechos decimal>` (`game/GameClient.java:8223`). */
  profile(id: number, rank: number, xpPercent: number, rights: number): string;
  /** `gEN<texto>` (`game/GameClient.java:8011-8042`). */
  editNote(text: string): string;
  /** `gEI<texto>` (`game/GameClient.java:8011-8042`). */
  editAnnounce(text: string): string;
  /** `gB<p|x|o|k>` (`game/GameClient.java:7690`). */
  boost(key: GuildBoostKey): string;
  /** `gb<hechizo>` (`game/GameClient.java:7720-7750`). */
  boostSpell(spellId: number): string;
  /** `gH`: colocar un recaudador (`game/GameClient.java:7926`). */
  placeCollector(): string;
  /**
   * `gf<mapa>`: ir al cercado del gremio con una poción de cercado (9035)
   * (`game/GameClient.java:7847-7871`, `teleportToGuildFarm`).
   */
  teleportFarm(mapId: number): string;
  /**
   * `gh<casa>`: ir a una casa del gremio con una poción de casa (8883). El Flash añade
   * `|<instancia>` (`Guild.as:102-105`), pero el servidor hace `parseInt` del resto y fallaría
   * (`game/GameClient.java:7897-7924`): se manda solo el id.
   */
  teleportHouse(houseId: number): string;
  /** `gF<id>`: retirar un recaudador (`game/GameClient.java:7873-7895`, derecho `POSPERCO`). */
  removeCollector(collectorId: number): string;
  /**
   * `gTJ<id>`: apuntarse a defender un recaudador atacado. El Flash añade `|<defensor>`
   * (`Guild.as:90-93`); el servidor no lo lee (`game/GameClient.java:8306-8340`).
   */
  joinDefense(collectorId: number): string;
  /** `gTV<id>`: dejar la defensa (`game/GameClient.java:8328-8333`). */
  leaveDefense(collectorId: number): string;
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
  teleportFarm: (mapId: number) => `gf${wireInt(mapId, "gf.mapId")}`,
  teleportHouse: (houseId: number) => `gh${wireInt(houseId, "gh.houseId")}`,
  removeCollector: (collectorId: number) =>
    `gF${wireInt(collectorId, "gF.id")}`,
  joinDefense: (collectorId: number) => `gTJ${wireInt(collectorId, "gTJ.id")}`,
  leaveDefense: (collectorId: number) => `gTV${wireInt(collectorId, "gTV.id")}`,
});
