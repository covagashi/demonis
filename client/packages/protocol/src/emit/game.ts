import { wireInt } from "./numbers";

/**
 * Emisores hacia el servidor de juego (entrada al mundo). Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-02-protocolo-base.md, T5.
 */

/** Idiomas que entiende el game (`game/GameClient.java:1999-2005`). */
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
  /** `AT<id>`; en Demonis el ticket es el id de cuenta (`game/GameClient.java:2132-2168`). */
  ticket(accountId: number): string;
  /** `AV` (`game/GameClient.java:1859-1861`). */
  regionalVersion(): string;
  /** `Ag<lang>` (`game/GameClient.java:1789-1791,1999-2005`). */
  language(lang: GameLanguage): string;
  /** `AL` (`game/GameClient.java:1801-1803,2090-2102`). */
  characterList(): string;
  /** `Af` (`game/GameClient.java:1786-1788,1994-1997`). */
  queuePosition(): string;
  /**
   * `AA<nombre>|<clase>|<sexo>|<c1>|<c2>|<c3>`, colores en decimal
   * (`game/GameClient.java:1872-1931`; AS2 `Account.as:114-117`).
   */
  createCharacter(args: CreateCharacterArgs): string;
  /**
   * `AD<id>|<respuesta>`: en la respuesta se quitan `|`, `\r`, `\n`, `\0` y los espacios pasan
   * a `%20` (`game/GameClient.java:1978-1992`).
   */
  deleteCharacter(id: number, answer: string): string;
  /** `AP`: pide un nombre aleatorio y el game responde `APK<nombre>` (`game/GameClient.java:1862-1868`). */
  requestRandomName(): string;
  /** `AS<id>` (`game/GameClient.java:1853-1855,2115-2130`). */
  selectCharacter(id: number): string;
  /**
   * `YSS1`: el cliente admite la casilla dedicada de piedra de alma (posición 17). Desde la
   * 1.8.102 el game ignora `GC` sin él (`game/GameClient.java:396-404,6378-6382`).
   */
  soulStoneSlot(): string;
  /** `GC1` (`game/GameClient.java:6319-6322`). */
  gameCreate(): string;
  /** `GI` en ASCII, nunca la `І` cirílica (`game/GameClient.java:6313,6343-6370`). */
  extraInfo(): string;
  /** `GD` (`game/GameClient.java:6326-6328`). */
  mapFull(): string;
}

// game/GameClient.java:2132-2168
function ticket(accountId: number): string {
  return `AT${wireInt(accountId, "AT.accountId")}`;
}

// game/GameClient.java:1859-1861
function regionalVersion(): string {
  return "AV";
}

// game/GameClient.java:1789-1791,1999-2005
function language(lang: GameLanguage): string {
  return `Ag${lang}`;
}

// game/GameClient.java:1801-1803,2090-2102
function characterList(): string {
  return "AL";
}

// game/GameClient.java:1786-1788,1994-1997
function queuePosition(): string {
  return "Af";
}

// game/GameClient.java:1872-1931 (infos[0]=nombre, [1]=clase, [2]=sexo, [3..5]=colores)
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

// game/GameClient.java:1978-1992 (la respuesta se compara con replace(" ", "%20"))
function deleteCharacter(id: number, answer: string): string {
  const clean = answer.replace(/[|\r\n\0]/g, "").replaceAll(" ", "%20");
  return `AD${wireInt(id, "AD.id")}|${clean}`;
}

// game/GameClient.java:1862-1868
function requestRandomName(): string {
  return "AP";
}

// game/GameClient.java:1853-1855,2115-2130
function selectCharacter(id: number): string {
  return `AS${wireInt(id, "AS.id")}`;
}

// game/GameClient.java:396-404 (comparación exacta con "YSS1")
function soulStoneSlot(): string {
  return "YSS1";
}

// game/GameClient.java:6319-6322
function gameCreate(): string {
  return "GC1";
}

// game/GameClient.java:6313,6343-6370 (ASCII; nunca la I cirilica)
function extraInfo(): string {
  return "GI";
}

// game/GameClient.java:6326-6328
function mapFull(): string {
  return "GD";
}

export const game: GameOut = Object.freeze({
  ticket,
  regionalVersion,
  language,
  characterList,
  queuePosition,
  createCharacter,
  deleteCharacter,
  requestRandomName,
  selectCharacter,
  soulStoneSlot,
  gameCreate,
  extraInfo,
  mapFull,
});
