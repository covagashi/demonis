/**
 * `out`: emisores de líneas cliente -> servidor (contrato C3).
 *
 * Reglas fijadas en el sprint 02 (T1):
 *
 * 1. Objeto congelado con un subobjeto congelado por familia: `out.login`, `out.game`,
 *    `out.basic`. Los sprints siguientes añaden familias (`out.move`, `out.fight`...) o
 *    emisores, nunca los cambian.
 * 2. Cada emisor es una función pura que devuelve la línea **sin terminador**: el `\n\0` lo
 *    añade solo el transporte (C1, `encodeClientLine`). La única línea con `\n` interno es
 *    `out.login.credentials`.
 * 3. Los emisores no validan reglas de juego (eso es de las intenciones de game-core, C4).
 *    Números: se escriben con `String(n)` en decimal; un número que no sea entero seguro
 *    (`Number.isSafeInteger`) lanza `RangeError`. Textos: se escriben tal cual salvo lo que
 *    diga la tabla del emisor (por ejemplo `deleteCharacter`).
 * 4. Ningún emisor genera `ù` (el game trocea por `ù`, `game/GameHandler.java:41-48`).
 * 5. Cada emisor cita en su comentario la fuente Java que consume la línea.
 *
 * Carpeta `emit/` y no `out/`: `.gitignore`, Biome y dependency-cruiser excluyen cualquier
 * ruta `out/` (salida de Electron), así que `src/out/` no se versionaría ni se comprobaría.
 */
import { type BasicOut, basic } from "./basic";
import { type ChatOut, chat } from "./chat";
import { type DemonisOut, demonis } from "./demonis";
import { type DialogOut, dialog } from "./dialog";
import { type ExchangeOut, exchange } from "./exchange";
import { type FightOut, fight } from "./fight";
import { type FriendsOut, friends } from "./friends";
import { type GameOut, game } from "./game";
import { type GuildOut, guild } from "./guild";
import { type HdvOut, hdv } from "./hdv";
import { type HeroesOut, heroes } from "./heroes";
import { type HouseOut, house } from "./house";
import { type HudOut, hud } from "./hud";
import { type ItemOut, item } from "./item";
import { type JobOut, job } from "./job";
import { type LeagueOut, league } from "./league";
import { type LoginOut, login } from "./login";
import { type MountOut, mount } from "./mount";
import { type MoveOut, move } from "./move";
import { type QuestOut, quest } from "./quest";
import { type ZaapOut, zaap } from "./zaap";

export type { AchievementArgs } from "./achievements";
export type { BasicOut } from "./basic";
export type { ChatOut } from "./chat";
export type { DemonisOut } from "./demonis";
export type { DialogOut } from "./dialog";
export type { ExchangeOut } from "./exchange";
export type { FightOut } from "./fight";
export type { FriendRef, FriendsOut } from "./friends";
export type { CreateCharacterArgs, GameLanguage, GameOut } from "./game";
export type {
  CreateGuildArgs,
  GuildBoostKey,
  GuildInfoSection,
  GuildOut,
} from "./guild";
export type { HdvDays, HdvOut, HdvSource } from "./hdv";
export type { HeroesOut } from "./heroes";
export type { HouseOut } from "./house";
export type { HudOut } from "./hud";
export type { ItemOut } from "./item";
export type { JobOut } from "./job";
export type { LoginOut } from "./login";
export type { MountOut, StableMoveOp } from "./mount";
export type { MoveOut } from "./move";
export type { QuestOut } from "./quest";
export type { ZaapOut } from "./zaap";

export interface Out {
  readonly login: LoginOut;
  readonly game: GameOut;
  readonly basic: BasicOut;
  readonly move: MoveOut;
  readonly hud: HudOut;
  readonly chat: ChatOut;
  readonly demonis: DemonisOut;
  readonly fight: FightOut;
  readonly heroes: HeroesOut;
  readonly exchange: ExchangeOut;
  readonly hdv: HdvOut;
  readonly item: ItemOut;
  readonly job: JobOut;
  readonly dialog: DialogOut;
  readonly friends: FriendsOut;
  readonly guild: GuildOut;
  readonly house: HouseOut;
  readonly mount: MountOut;
  readonly zaap: ZaapOut;
  readonly quest: QuestOut;
  readonly league: LeagueOut;
}

export const out: Out = Object.freeze({
  login,
  game,
  basic,
  move,
  hud,
  chat,
  demonis,
  fight,
  heroes,
  exchange,
  hdv,
  item,
  job,
  dialog,
  friends,
  guild,
  house,
  mount,
  zaap,
  quest,
  league,
});
