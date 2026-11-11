import { wireInt } from "./numbers";

/**
 * Emisores hacia el servidor de juego (entrada al mundo). Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-02-protocolo-base.md, T5.
 */

/** Idiomas que entiende el game (`game/GameClient.java:2012-2018`). */
export type GameLanguage = "es" | "fr" | "en";

/** Argumentos de `createCharacter`. */
export interface CreateCharacterArgs {
  name: string;
  classId: number;
  sex: number;
  /** Decimal; `-1` = sin color. */
  colors: readonly [number, number, number];
}

export interface GameOut {
  /**
   * `Apk` reinicia las características conservando los pergaminos; `Apc` también los pergaminos
   * (`game/GameClient.java:1836-1866`, Demonis).
   */
  resetStats(keepScrolls: boolean): string;
  /** `AG<plantilla>|<personaje>`: da un regalo de la cuenta a un personaje (`game/GameClient.java:2053-2114`). */
  attributeGift(templateId: number, characterId: number): string;
  /** `AT<id>`; en Demonis el ticket es el id de cuenta (`game/GameClient.java:2145-2181`). */
  ticket(accountId: number): string;
  /** `AV` (`game/GameClient.java:1872-1874`). */
  regionalVersion(): string;
  /** `Ag<lang>` (`game/GameClient.java:1802-1804,2012-2018`). */
  language(lang: GameLanguage): string;
  /** `AL` (`game/GameClient.java:1814-1816,2103-2115`). */
  characterList(): string;
  /** `Af` (`game/GameClient.java:1799-1801,2007-2010`). */
  queuePosition(): string;
  /**
   * `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>`, colores en decimal
   * (`game/GameClient.java:1885-1944`; AS2 `Account.as:114-117`).
   */
  createCharacter(args: CreateCharacterArgs): string;
  /**
   * `AD<id>|<respuesta>`: en la respuesta se quitan `|`, `\r`, `\n`, `\0` y los espacios pasan
   * a `%20` (`game/GameClient.java:1991-2005`).
   */
  deleteCharacter(id: number, answer: string): string;
  /** `AP`: pide un nombre aleatorio y el game responde `APK<nombre>` (`game/GameClient.java:1875-1881`). */
  requestRandomName(): string;
  /** `AS<id>` (`game/GameClient.java:1866-1868,2128-2143`). */
  selectCharacter(id: number): string;
  /**
   * `AR<id>`: reinicia un personaje muerto del modo heroico (nivel 1, sin oficios ni equipo); el
   * game reenvía la lista (sprint 52, H51; `game/GameClient.java:1833-1834`, `dofus/aks/Account.as:131-134`).
   */
  resetCharacter(id: number): string;
  /**
   * `YSS1`: el cliente admite la casilla dedicada de piedra de alma (posición 17). Desde la
   * 1.8.102 el game ignora `GC` sin él (`game/GameClient.java:401-409,6395-6399`).
   */
  soulStoneSlot(): string;
  /** `GC1` (`game/GameClient.java:6336-6339`). */
  gameCreate(): string;
  /** `GI` en ASCII, nunca la `І` cirílica (`game/GameClient.java:6330,6360-6387`). */
  extraInfo(): string;
  /** `GD` (`game/GameClient.java:6343-6345`). */
  mapFull(): string;
}

// game/GameClient.java:2145-2181
function ticket(accountId: number): string {
  return `AT${wireInt(accountId, "AT.accountId")}`;
}

// game/GameClient.java:1872-1874
function regionalVersion(): string {
  return "AV";
}

// game/GameClient.java:1836-1866
function resetStats(keepScrolls: boolean): string {
  return keepScrolls ? "Apk" : "Apc";
}

// game/GameClient.java:1821-1823,2053-2114
function attributeGift(templateId: number, characterId: number): string {
  return `AG${wireInt(templateId, "AG.templateId")}|${wireInt(characterId, "AG.characterId")}`;
}

// game/GameClient.java:1802-1804,2012-2018
function language(lang: GameLanguage): string {
  return `Ag${lang}`;
}

// game/GameClient.java:1814-1816,2103-2115
function characterList(): string {
  return "AL";
}

// game/GameClient.java:1799-1801,2007-2010
function queuePosition(): string {
  return "Af";
}

// game/GameClient.java:1885-1944 (infos[0]=nombre, [1]=clase, [2]=sexo, [3..5]=colores)
function createCharacter(args: CreateCharacterArgs): string {
  const [c1, c2, c3] = args.colors;
  return [
    `AA${args.name}`,
    wireInt(args.classId, "AA.classId"),
    wireInt(args.sex, "AA.sex"),
    wireInt(c1, "AA.color1"),
    wireInt(c2, "AA.color2"),
    wireInt(c3, "AA.color3"),
  ].join("|");
}

// game/GameClient.java:1991-2005 (la respuesta se compara con replace(" ", "%20"))
function deleteCharacter(id: number, answer: string): string {
  const clean = answer.replace(/[|\r\n\0]/g, "").replaceAll(" ", "%20");
  return `AD${wireInt(id, "AD.id")}|${clean}`;
}

// game/GameClient.java:1875-1881
function requestRandomName(): string {
  return "AP";
}

// game/GameClient.java:1866-1868,2128-2143
function selectCharacter(id: number): string {
  return `AS${wireInt(id, "AS.id")}`;
}

// game/GameClient.java:401-409 (comparación exacta con "YSS1")
function soulStoneSlot(): string {
  return "YSS1";
}

// game/GameClient.java:6336-6339
function gameCreate(): string {
  return "GC1";
}

// game/GameClient.java:6330,6360-6387 (ASCII; nunca la I cirilica)
function extraInfo(): string {
  return "GI";
}

// game/GameClient.java:6343-6345
function mapFull(): string {
  return "GD";
}

// game/GameClient.java:1833-1834; dofus/aks/Account.as:131-134
function resetCharacter(id: number): string {
  if (!Number.isSafeInteger(id) || id < 0) {
    throw new RangeError(`AR.id: ${id}`);
  }
  return `AR${id}`;
}

export const game: GameOut = Object.freeze({
  ticket,
  regionalVersion,
  language,
  attributeGift,
  resetStats,
  characterList,
  queuePosition,
  createCharacter,
  deleteCharacter,
  requestRandomName,
  selectCharacter,
  resetCharacter,
  soulStoneSlot,
  gameCreate,
  extraInfo,
  mapFull,
});
