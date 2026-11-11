/** Tipos de las intenciones del sprint 04 (C4). */

import type {
  EdgeDir,
  GuildBoostKey,
  HdvDays,
  HdvLot,
  HdvSource,
} from "@dc/protocol";

import type { ChatItemRef } from "../chat/types";
import type { Effect } from "../session/autoReplies";
import type { FmStopReason } from "../state/fm";
import type { HeroTeamAction } from "../state/heroTeam";
import type { GuildTabName, Language, SessionState } from "../state/types";
import type { TutorialEvent, TutorialScript } from "../tutorial/types";

export interface LoginIntent {
  type: "login";
  account: string;
  password: string;
  serverId?: number;
  characterId?: number;
  language?: Language;
}
export interface SubmitNicknameIntent {
  type: "submitNickname";
  nickname: string;
}
export interface SelectServerIntent {
  type: "selectServer";
  serverId: number;
}
export interface SelectCharacterIntent {
  type: "selectCharacter";
  characterId: number;
}
export interface CreateCharacterIntent {
  type: "createCharacter";
  name: string;
  classId: number;
  sex: number;
  colors: readonly [number, number, number];
}
/** `AD<id>|<respuesta>`; la respuesta se limpia al emitir (`GameClient.java:1991-2005`). */
export interface DeleteCharacterIntent {
  type: "deleteCharacter";
  characterId: number;
  secretAnswer: string;
}
/** `AP`: pide un nombre aleatorio; llega `APK<nombre>` y el reducer lo deja en `randomName`. */
export interface RequestRandomNameIntent {
  type: "requestRandomName";
}
export interface AdminCommandIntent {
  type: "adminCommand";
  command: string;
}
/** `dV`: cierra el documento abierto (cartel, libro, pista). */
export interface CloseDocumentIntent {
  type: "closeDocument";
}
/**
 * `GA034<misión>` y `dV`: «Ponerse en busca de…» de un pergamino (H73). Manda la acción 34 y
 * cierra el documento (`DocumentParchment.onHref`, `DocumentParchment.as:83-93`).
 */
export interface AcceptDocumentQuestIntent {
  type: "acceptDocumentQuest";
  questId: number;
}
/** `AG<plantilla>|<personaje>`: da un regalo de la cuenta en la elección de personaje (H12). */
export interface AttributeGiftIntent {
  type: "attributeGift";
  templateId: number;
  characterId: number;
}
/** `Apk`/`Apc`: reinicio gratuito de características de Demonis (sprint 47, H47). */
export interface ResetStatsIntent {
  type: "resetStats";
  keepScrolls: boolean;
}
/**
 * Objeto vivo (sprint 47, H38): disociar, alimentar con `victimGuid` o cambiar a `skin`. `link`
 * (sprint 53) manda `Ol<guid>`: vincula el objeto al personaje o lo desvincula.
 */
export interface ObviIntent {
  type: "obvi";
  action: "dissociate" | "feed" | "skin" | "link";
  guid: number;
  victimGuid?: number;
  skin?: number;
}
/** `FJS` (ir junto a la pareja) o `FJC±` con `follow` (seguirla); sprint 47, H50. */
export interface SpouseIntent {
  type: "spouse";
  action: "join" | "follow" | "unfollow";
}
/** Ignora a un jugador durante la sesión (sin paquete; sprint 47, H36). */
export interface IgnorePlayerIntent {
  type: "ignorePlayer";
  name: string;
}
/** `HS`: cambiar de personaje sin cerrar la sesión (sprint 47, H15). Fuera de pelea. */
export interface SwitchCharacterIntent {
  type: "switchCharacter";
}
export interface DisconnectIntent {
  type: "disconnect";
}
/** Vuelve a pedir el mapa completo (`GD`), p. ej. tras un `GDM` que no se pudo decodificar. */
export interface RequestMapIntent {
  type: "requestMap";
}
/**
 * Pide la hora del servidor (`BD`; contesta `BD` y `BT`) para el ciclo día/noche (sprint 30 T8).
 * Rechaza con `busy` si ya se conoce o hay una petición de menos de 60 s.
 */
export interface RequestServerTimeIntent {
  type: "requestServerTime";
}

/**
 * Gesto `eU<id>` (sentarse es el 1). Solo fuera de pelea y con un gesto que el personaje conozca
 * (`eL`); el servidor ignora los demás (`game/GameClient.java:6106-6118`).
 */
export interface UseEmoteIntent {
  type: "useEmote";
  emote: number;
}

/**
 * Carita `BS<id>` (sprint 51, H34): una de las 15 del selector (`Smileys.as:45-56`), también en
 * pelea; el servidor la difunde con `cS` (`client/Player.java:3192-3203`).
 */
export interface UseSmileyIntent {
  type: "useSmiley";
  smiley: number;
}

/** Guion del minijuego ya cargado, o `null` si no se pudo leer (sprint 52, H17). */
export interface TutorialStartIntent {
  type: "tutorialStart";
  /** Clave del `TC` (`<id>_<versión>`). */
  key: string;
  script: TutorialScript | null;
  /** Aviso del chat cuando `script` es `null` (`NO_TUTORIALDATA_FILE`). */
  errorText?: string;
}

/** `eD<dir>`: orientación del personaje (sprint 52, H51). */
export interface SetDirectionIntent {
  type: "setDirection";
  dir: number;
}

/** `GF`: liberar el alma desde la tumba. */
export interface FreeSoulIntent {
  type: "freeSoul";
}

/** Respuesta a la pregunta de boda (`GA618`/`GA619`). */
export interface AnswerMarriageIntent {
  type: "answerMarriage";
  accept: boolean;
}

/** Fin o salto de la cinemática (`onCinematicFinished`); no manda nada. */
export interface CinematicEndIntent {
  type: "cinematicEnd";
}

/** Aceptar la bienvenida de `TB` (`AskGameBegin`); no manda nada. */
export interface GameBeginOkIntent {
  type: "gameBeginOk";
}

/** `BW<nombre>`: ¿quién es? (vacío: uno mismo). */
export interface WhoIsIntent {
  type: "whoIs";
  name: string;
}

/** `BYA` o `BYI`: cambia el estado ausente o invisible. */
export interface PlayerStateIntent {
  type: "playerState";
  state: "away" | "invisible";
}

/** `BaM<x>,<y>`: teletransporte de MJ a unas coordenadas. */
export interface GmMoveIntent {
  type: "gmMove";
  x: number;
  y: number;
}

/** `AR<id>`: reiniciar un personaje muerto del modo heroico. */
export interface ResetCharacterIntent {
  type: "resetCharacter";
  characterId: number;
}

/** Paso del reloj del minijuego (`attachTutorialDriver`). */
export interface TutorialTickIntent {
  type: "tutorialTick";
}

/** Clic en una celda o un actor mientras dura el minijuego. */
export interface TutorialClickIntent {
  type: "tutorialClick";
  event: TutorialEvent;
}

/** Abandono del minijuego (botón «Salir del modo guía» o cierre). */
export interface TutorialCancelIntent {
  type: "tutorialCancel";
}

/** Clic en una celda fuera de pelea (sprint 14, `intents/move.ts`). */
export interface MoveToIntent {
  type: "moveTo";
  cell: number;
  /**
   * Sprint 30 (T6a, `general.ignoreFastClicks` apagado): no descarta el clic aunque pase menos de
   * 800 ms desde el último `GA001`. Ausente o `false` = se ignora (comportamiento del Flash).
   */
  allowFast?: boolean;
}

/** Usa la skill `skillId` del objeto de `cell`: clic en la celda y `GA500` (sprint 14 T4). */
export interface UseObjectIntent {
  type: "useObject";
  cell: number;
  skillId: number;
}
/** Ataca el grupo de monstruos `groupId`: clic en su celda y `YAM` (sprint 14 T4). */
export interface AttackGroupIntent {
  type: "attackGroup";
  groupId: number;
}
/** Tecla `SHOWTRIGGERS`: devuelve las celdas de salida, no envía nada (sprint 14 T4). */
export interface ShowTriggersIntent {
  type: "showTriggers";
}

/** `SM<hechizo>|<posición>`: mueve un hechizo a la posición 1 a 31 de la barra (sprint 16 T3). */
export interface MoveSpellShortcutIntent {
  type: "moveSpellShortcut";
  spellId: number;
  position: number;
}
/** `SR<posición>`: quita el hechizo de la posición 1 a 31. */
export interface RemoveSpellShortcutIntent {
  type: "removeSpellShortcut";
  position: number;
}
/** `AB<stat>|<puntos>`: reparte capital en una característica, stat 10 a 15 (sprint 21 T4). */
export interface BoostStatIntent {
  type: "boostStat";
  statId: number;
  points: number;
}
/** `SB<hechizo>`: sube el hechizo un nivel (sprint 21 T4). */
export interface UpgradeSpellIntent {
  type: "upgradeSpell";
  spellId: number;
}
/** `SD<hechizo>`: baja el hechizo un nivel; no en pelea (sprint 21 T4). */
export interface DowngradeSpellIntent {
  type: "downgradeSpell";
  spellId: number;
}
/** `SF<id>`: olvida un hechizo en la ventana del Dopeul; `spellId: -1` la cierra sin olvidar. */
export interface ForgetSpellIntent {
  type: "forgetSpell";
  spellId: number;
}
/**
 * `OrA<posición>;<guid decimal>`. `guid` es el del inventario (que `ASK` y `OAKO` mandan en hex y
 * el protocolo ya convierte a número); `-1` a `-10` es un conjunto rápido.
 */
export interface SetItemShortcutIntent {
  type: "setItemShortcut";
  position: number;
  guid: number;
}
/** `OrM<a>;<b>`: mueve un acceso de objeto entre posiciones distintas de 1 a 30. */
export interface MoveItemShortcutIntent {
  type: "moveItemShortcut";
  from: number;
  to: number;
}
/** `OrR<posición>` (1 a 30). */
export interface RemoveItemShortcutIntent {
  type: "removeItemShortcut";
  position: number;
}
/**
 * `JO<indiceCliente>|<bits>|<casillas>`: opciones de un oficio (sprint 21 T5). `jobId` es el id
 * del oficio (`lang.jobs`); la intención lo traduce al índice de cliente.
 */
export interface SetJobOptionsIntent {
  type: "setJobOptions";
  jobId: number;
  cheap: boolean;
  freeOnFail: boolean;
  noResource: boolean;
  publicSlots: number;
}
/** `EJF<oficio>`: artesanos de ese oficio en el libro abierto (sprint 48, H39). */
export interface FindCraftersIntent {
  type: "findCrafters";
  jobId: number;
}
/** `EW+`/`EW-`: modo público de los oficios (sprint 48, H39). */
export interface SetPublicModeIntent {
  type: "setPublicMode";
  enabled: boolean;
}
/**
 * Taller con cliente (sprint 48, H23): `invite` manda `ER12|<id>|<skill>` (el artesano invita) y
 * `ask` manda `ER13|<id>|<skill>` (el cliente pide a un artesano del mapa).
 */
export interface RequestCraftIntent {
  type: "requestCraft";
  mode: "invite" | "ask";
  playerId: number;
  skillId: number;
}
/** `EP<1|2>O±<guid>|<cant>`: objeto del pago del taller con cliente; solo el cliente. */
export interface PayItemIntent {
  type: "payItem";
  bar: 1 | 2;
  add: boolean;
  guid: number;
  quantity: number;
}
/** `EP<1|2>G<kamas>`: kamas del pago (total, no incremento); solo el cliente. */
export interface PayKamasIntent {
  type: "payKamas";
  bar: 1 | 2;
  kamas: number;
}
/** `YCF|S`: estado de la fabricación con bolsa y banco (sprint 48, H58). */
export interface BankCraftReadIntent {
  type: "bankCraftRead";
}
/** `YCF|C`: fabrica `count` veces la receta con ingredientes de la bolsa y el banco. */
export interface BankCraftMakeIntent {
  type: "bankCraftMake";
  template: number;
  count: number;
  signed: boolean;
}
/** `WU<mapa>`: viaja en zaap a un destino de la lista `WC` (sprint 24 T2). */
export interface UseZaapIntent {
  type: "useZaap";
  mapId: number;
}
/** `Wu<mapa>`: viaja en zaapi a un destino de la lista `Wc` (sprint 24 T2). */
export interface UseZaapiIntent {
  type: "useZaapi";
  mapId: number;
}
/** `WV` (zaap) o `Wv` (zaapi) según la ventana abierta (sprint 24 T2). */
export interface CloseZaapIntent {
  type: "closeZaap";
}
export type ZaapIntent = UseZaapIntent | UseZaapiIntent | CloseZaapIntent;

// Sprint 25 (mercadillo; `intents/hdv.ts`). `lot` es el tamaño del lote en unidades (1, 10 o 100).
/** `EHT<categoría>`: abre una categoría del HDV en modo compra. */
export interface HdvOpenTypeIntent {
  type: "hdvOpenType";
  /** Tipo de objeto (uno de `exchange.hdv.info.types`). */
  category: number;
}
/** `EHl<id>` y `EHP<id>` (y `YIS<id>` si el modelo tiene panoplia). */
export interface HdvSelectIntent {
  type: "hdvSelect";
  templateId: number;
}
/**
 * `EHB<línea>|<lote>|<precio>`. `price` es el precio que el jugador ha visto y confirmado: si la
 * línea ya no lo tiene (llegó un `EHm+` entre medias) se rechaza con `changed` y no se envía nada.
 */
export interface HdvBuyIntent {
  type: "hdvBuy";
  lineId: number;
  lot: HdvLot;
  price: number;
}
/** `EHS<categoría>|<id>`. */
export interface HdvSearchIntent {
  type: "hdvSearch";
  category: number;
  templateId: number;
}
/** `EMO+<guid>|<lote>|<precio del lote>`: pone a la venta (modo venta). */
export interface HdvSellIntent {
  type: "hdvSell";
  guid: number;
  lot: HdvLot;
  price: number;
}
/**
 * `ER10`/`ER11` con el otro modo del mercadillo abierto: «Modo venta» y «Modo compra» (sprint 25
 * T7). El servidor cierra el intercambio actual (`EV`) y abre el pedido (`ECK10`/`ECK11`).
 */
export interface HdvSwitchModeIntent {
  type: "hdvSwitchMode";
  mode: "buy" | "sell";
}
/** `EMO-<idOferta>|1`: retira una oferta propia (modo venta). */
export interface HdvWithdrawIntent {
  type: "hdvWithdraw";
  offerId: number;
}
/** `YHV|<req>|<página>`: «Mis ventas». */
export interface HdvHistoryPageIntent {
  type: "hdvHistoryPage";
  page: number;
}
/** `YHM|<req>|H|…`: ventas propias filtradas («Estadísticas»). */
export interface HdvSalesQueryIntent {
  type: "hdvSalesQuery";
  page: number;
  days: HdvDays;
  /** Tipo de objeto, 0 = todos. */
  itemType: number;
  /** Texto sin codificar (≤ 64 caracteres codificados). */
  search: string;
}
/** `YHM|<req>|M|…`: mercado de un modelo. */
export interface HdvMarketQueryIntent {
  type: "hdvMarketQuery";
  templateId: number;
  days: HdvDays;
  /** 0 jugadores, 1 HDV automático, 2 ambos. */
  source: HdvSource;
}
export type HdvIntent =
  | HdvOpenTypeIntent
  | HdvSelectIntent
  | HdvBuyIntent
  | HdvSearchIntent
  | HdvSellIntent
  | HdvSwitchModeIntent
  | HdvWithdrawIntent
  | HdvHistoryPageIntent
  | HdvSalesQueryIntent
  | HdvMarketQueryIntent;
/** `PI<nombre>`: invita a un jugador al grupo (sprint 16 T3). */
export interface PartyInviteIntent {
  type: "partyInvite";
  name: string;
}
/** `PA`: acepta la invitación a grupo pendiente (sprint 23 T2). */
export interface AcceptPartyIntent {
  type: "acceptParty";
}
/** `PR`: rechaza la invitación a grupo pendiente. */
export interface RefusePartyIntent {
  type: "refuseParty";
}
/** `PV`: sale del grupo. */
export interface LeavePartyIntent {
  type: "leaveParty";
}
/** `PV<id>`: el jefe expulsa a un miembro. */
export interface KickFromPartyIntent {
  type: "kickFromParty";
  id: number;
}
/** `PF+<id>` / `PF-<id>`: seguir o dejar de seguir a un miembro. */
export interface FollowMemberIntent {
  type: "followMember";
  id: number;
  on: boolean;
}
/** `PG+<id>` / `PG-<id>`: el jefe hace que todos sigan a un miembro. */
export interface AllFollowIntent {
  type: "allFollow";
  id: number;
  on: boolean;
}
/** `PW`: pide la posición de los miembros (llega `IH`). */
export interface LocatePartyIntent {
  type: "locateParty";
}
/**
 * Habla en un canal (sprint 16, `intents/chat.ts`). `channel` es una letra (`*`, `#`, `$`, `%`,
 * `!`, `:`, `?`, `^`, `@`) o un nombre de personaje (privado). `text` lleva `[Nombre]` donde van
 * los objetos de `items`, en orden.
 */
export interface SayIntent {
  type: "say";
  channel: string;
  text: string;
  items?: ChatItemRef[];
}
/**
 * Comando de chat `.xxx` por la cola de la sesión (sprint 27, T2; `intents/commands.ts`). El texto
 * va sin `BM*|` ni `|` final; la cola respeta el antiflood del canal general.
 */
export interface RunCommandIntent {
  type: "runCommand";
  text: string;
  key?: string | undefined;
}
/**
 * Intenciones de logros (sprint 27 T3; `intents/achievements.ts`). Todas salen por la cola de
 * comandos de chat como `.succes ...`.
 */
export interface AchievementsOpenIntent {
  type: "achievementsOpen";
}
export interface AchievementsListIntent {
  type: "achievementsList";
  /** 0..999. */
  page: number;
  /** 0..(categorías - 1); 0 = Síntesis. */
  category: number;
  /** 0..7 (`AchievementPresentation.java:13-19`). */
  filter: number;
  /** Búsqueda libre; vacío o ausente = sin búsqueda. */
  query?: string | undefined;
}
export interface AchievementDetailIntent {
  type: "achievementDetail";
  id: number;
}
export interface AchievementRewardsIntent {
  type: "achievementRewards";
}
export interface AchievementClaimIntent {
  type: "achievementClaim";
  id: number;
}
export interface AchievementClaimAllIntent {
  type: "achievementClaimAll";
  /** 1 a 256 ids. */
  ids: number[];
}
export interface AchievementPinnedRefreshIntent {
  type: "achievementPinnedRefresh";
  /** 0 a 3 ids (vacío solo limpia `pinned` en local). */
  ids: number[];
}
export type AchievementIntent =
  | AchievementsOpenIntent
  | AchievementsListIntent
  | AchievementDetailIntent
  | AchievementRewardsIntent
  | AchievementClaimIntent
  | AchievementClaimAllIntent
  | AchievementPinnedRefreshIntent;
/**
 * Intenciones de doble clase y Prestigio (sprint 28 T2; `intents/dualClass.ts` y
 * `intents/prestige.ts`). Rechazos: `phase` (no hay personaje en el mundo), `fight`, `unavailable`
 * (sin `YDC` todavía), `busy` (petición de doble clase pendiente) e `invalid` (clase no
 * permitida, ya hay secundaria o no hay secundaria que quitar).
 */
export interface DualClassQueryIntent {
  type: "dualClassQuery";
}
export interface DualClassChooseIntent {
  type: "dualClassChoose";
  /** Debe estar en `dualClass.allowed`. */
  classId: number;
}
export interface DualClassRemoveIntent {
  type: "dualClassRemove";
}
/** `YPR|OPEN`: estado y catálogo. Mínimo 350 ms entre peticiones `YPR`. */
export interface PrestigeOpenIntent {
  type: "prestigeOpen";
}
/** `YPR|STATE`: solo estado; no pisa un `prestigeOpen` pendiente. */
export interface PrestigeRefreshIntent {
  type: "prestigeRefresh";
}
export type DualClassIntent =
  | DualClassQueryIntent
  | DualClassChooseIntent
  | DualClassRemoveIntent;
export type PrestigeIntent = PrestigeOpenIntent | PrestigeRefreshIntent;
/**
 * Diario de misiones (sprint 29 T2; `intents/quests.ts`). `questsOpen` abre el diario y manda
 * `QL`; `questsClose` lo cierra; `questDetail` manda `QS<id>` (solo ids de la lista; rechazo
 * `notFound`); `questsRefresh` manda `QL` y `QS<openId>` como mucho una vez por segundo.
 */
export interface QuestsOpenIntent {
  type: "questsOpen";
}
export interface QuestsCloseIntent {
  type: "questsClose";
}
export interface QuestDetailIntent {
  type: "questDetail";
  id: number;
}
export interface QuestsRefreshIntent {
  type: "questsRefresh";
}
/** `.fouiller` por la cola de comandos (sprint 29 T2; `intents/frigost.ts`). */
export interface SearchSpotIntent {
  type: "searchSpot";
}
/**
 * Tienda de puntos de Pippop (sprint 42; `intents/donations.ts`). `pointsShopOpen` es `.boutique`
 * por la cola de comandos; `pointsShopBuy` es `EB<plantilla>|<cantidad>` con `ECK20` abierto
 * (`quantity` 1 por defecto). Rechazos: `fight`, `busy`, `invalid`, `notFound` y `kamas` (saldo
 * insuficiente o negativo).
 */
export interface PointsShopOpenIntent {
  type: "pointsShopOpen";
}
export interface PointsShopBuyIntent {
  type: "pointsShopBuy";
  templateId: number;
  quantity?: number | undefined;
}
export type DonationsIntent = PointsShopOpenIntent | PointsShopBuyIntent;
/**
 * Kolizeum con fantasmas y liga (sprints 44 y 45; `intents/league.ts`). `leagueInfo` es `YKZ|I`,
 * `leagueJoin` `YKZ|J` (rechaza en combate, en la cola o con un intercambio o diálogo),
 * `leagueLeave` `YKZ|Q`, `leagueConfigure` `YKZ|C` (perfil `a`, `d` o `r` y hasta 3 hechizos
 * distintos del personaje), `leagueRanking` `YKZ|T` (página desde 0; `filter` solo fuera del
 * ámbito general) y `leagueProfile` `YKZ|P`. Rechazos: `phase`, `fight`, `busy` e `invalid`.
 */
export interface LeagueInfoIntent {
  type: "leagueInfo";
}
export interface LeagueJoinIntent {
  type: "leagueJoin";
}
export interface LeagueLeaveIntent {
  type: "leagueLeave";
}
export interface LeagueConfigureIntent {
  type: "leagueConfigure";
  profile: "a" | "d" | "r";
  spells?: readonly number[] | undefined;
}
export interface LeagueRankingIntent {
  type: "leagueRanking";
  scope: "g" | "d" | "c";
  filter?: number | null | undefined;
  page?: number | undefined;
}
export interface LeagueProfileIntent {
  type: "leagueProfile";
  playerId: number;
}
export type LeagueIntent =
  | LeagueInfoIntent
  | LeagueJoinIntent
  | LeagueLeaveIntent
  | LeagueConfigureIntent
  | LeagueRankingIntent
  | LeagueProfileIntent;
export type QuestIntent =
  | QuestsOpenIntent
  | QuestsCloseIntent
  | QuestDetailIntent
  | QuestsRefreshIntent
  | SearchSpotIntent;
/**
 * Gladiatrool (sprint 29 T6; `intents/gladiatrool.ts`). `gladiaAction` es una transacción
 * `YGA|<acción>|<idPetición>|<revisión>|<arg>|<hueco>`: cierra la puerta de salida de la sesión
 * hasta el siguiente `YGS`. `requestId` lo rellena `Session.do` con el generador inyectado
 * (`CreateSessionOptions.gladiaRequestId`) si falta. Rechazos: `phase`, `unavailable` (aún sin
 * `YGS`), `gladiatroolPending` (ya hay una transacción abierta), `slot` (hueco fuera de -2..3),
 * `tooLong` (`arg` de más de 120 caracteres) e `invalid` (acción, `arg` con `|` o id inválidos).
 * `gladiaView` sale con un mínimo de 300 ms entre dos; `gladiaExit` se rechaza en combate (`fight`).
 */
export interface GladiaActionIntent {
  type: "gladiaAction";
  /** `start`, `wallet`, `reward`, `buy`, `replace`, `sell`, `merge`, `reroll`, `next`. */
  action: string;
  /** Por defecto vacío. */
  arg?: string;
  /** Hueco -2..3; por defecto 0. */
  slot?: number;
  requestId?: string;
}
export interface GladiaViewIntent {
  type: "gladiaView";
}
export interface GladiaExitIntent {
  type: "gladiaExit";
}
export type GladiatroolIntent =
  | GladiaActionIntent
  | GladiaViewIntent
  | GladiaExitIntent;
/** `YEQ`: pide las salidas de borde; responde `YEM` (sprint 29 T3). Fuera de pelea. */
export interface EdgeQueryIntent {
  type: "edgeQuery";
}
/** `YED|<dir>`: ruta de un salto al borde `dir`; solo si el último `YEM` la ofrece (sprint 29 T3). */
export interface EdgeGoIntent {
  type: "edgeGo";
  dir: EdgeDir;
}
/** `YAP|x|y`: Autopilot a las coordenadas del mapa; rechaza las actuales (sprint 29 T3). */
export interface AutopilotToIntent {
  type: "autopilotTo";
  x: number;
  y: number;
}
/** `YAC`: cancela el Autopilot; solo si está activo (sprint 29 T3). */
export interface AutopilotCancelIntent {
  type: "autopilotCancel";
}
export type NavigationIntent =
  | EdgeQueryIntent
  | EdgeGoIntent
  | AutopilotToIntent
  | AutopilotCancelIntent;
/** Activa o desactiva canales (`cC`); `letter` puede traer varias letras, un paquete por letra. */
export interface SetChannelIntent {
  type: "setChannel";
  letter: string;
  on: boolean;
}
/** Alias de `setChannel` con el nombre del plan del sprint 23 (misma semántica y manejador). */
export interface ToggleChannelIntent {
  type: "toggleChannel";
  letter: string;
  on: boolean;
}
/** Susurro `BM<nombre>|<texto>|`; abre la conversación privada en `ChatState.privates` (sprint 23). */
export interface WhisperIntent {
  type: "whisper";
  name: string;
  text: string;
}
/** Intención local, sin envío: marca como leída una pestaña del chat (`chat/tabs.ts`). */
export interface ReadChatTabIntent {
  type: "readChatTab";
  tab: string;
}

/** Intención local, sin envío: cierra la conversación privada con `name` (`x` de su pestaña). */
export interface ClosePrivateChatIntent {
  type: "closePrivateChat";
  name: string;
}

/**
 * Intenciones de pelea (sprint 17). T1 fija los tipos; T6 las implementa en `intents/fight.ts`
 * y añade `FightIntent` a `Intent`, al registro y a `handleIntent`. Motivos de rechazo y líneas:
 * `docs/fight.md`, sección T6.
 */
export interface FightPlaceIntent {
  type: "fightPlace";
  cell: number;
}
export interface FightSwapIntent {
  type: "fightSwap";
  fighterId: number;
}
export interface FightMoveControlledIntent {
  type: "fightMoveControlled";
  fighterId: number;
  cell: number;
}
export interface FightReadyIntent {
  type: "fightReady";
  ready: boolean;
}
export interface FightMoveIntent {
  type: "fightMove";
  cell: number;
}
/** La `castSpell` de C4. */
export interface CastSpellIntent {
  type: "castSpell";
  spellId: number;
  cell: number;
}
export interface WeaponAttackIntent {
  type: "weaponAttack";
  cell: number;
}
/** La `passTurn` de C4. */
export interface PassTurnIntent {
  type: "passTurn";
}
export interface LeaveFightIntent {
  type: "leaveFight";
}
/** `fL`: pide las peleas del mapa (sprint 47, H18). */
export interface ListFightsIntent {
  type: "listFights";
}
/** `fD<id>`: pide los luchadores de una pelea del mapa. */
export interface FightDetailsIntent {
  type: "fightDetails";
  fightId: number;
}
/** `GA903<pelea>[;<jefe>]`: espectar (sin `leaderId`) o unirse al bando de ese jefe (H18, H19). */
export interface JoinFightIntent {
  type: "joinFight";
  fightId: number;
  leaderId?: number;
}
/** `Gf<celda>`: enseña una celda al equipo (sprint 50, H43; `FightOptionButtons.as` `_btnFlag`). */
export interface FightShowCellIntent {
  type: "fightShowCell";
  cell: number;
}
/** `Gdi<reto>`: pide la celda del objetivo del reto (sprint 50, H43; `FightChallengeViewer.as`). */
export interface FightChallengeTargetIntent {
  type: "fightChallengeTarget";
  challengeType: number;
}
/** `GA909<id>`: atacar al recaudador del mapa (sprint 50, H51; `DofusBattlefield.as:1906`). */
export interface AttackCollectorIntent {
  type: "attackCollector";
  actorId: number;
}
/** `fN`/`fP`/`fH`/`fS`: alterna una opción de la pelea (sprint 47, H20). */
export interface FightOptionIntent {
  type: "fightOption";
  option: "lock" | "partyOnly" | "help" | "spectators";
}
export interface KickFromFightIntent {
  type: "kickFromFight";
  playerId: number;
}
export interface ChallengePlayerIntent {
  type: "challengePlayer";
  playerId: number;
}
export interface AcceptChallengeIntent {
  type: "acceptChallenge";
  playerId: number;
}
export interface RefuseChallengeIntent {
  type: "refuseChallenge";
  playerId: number;
}
export type FightIntent =
  | FightPlaceIntent
  | FightSwapIntent
  | FightMoveControlledIntent
  | FightReadyIntent
  | FightMoveIntent
  | CastSpellIntent
  | WeaponAttackIntent
  | PassTurnIntent
  | LeaveFightIntent
  | KickFromFightIntent
  | FightOptionIntent
  | FightShowCellIntent
  | FightChallengeTargetIntent
  | AttackCollectorIntent
  | ListFightsIntent
  | FightDetailsIntent
  | JoinFightIntent
  | ChallengePlayerIntent
  | AcceptChallengeIntent
  | RefuseChallengeIntent;

/** Motivos de `checkSpellCast` (`rules/spellCast.ts`, T4), en su orden. */
export type SpellCastFailure =
  | "notMyTurn"
  | "unknownSpell"
  | "ap"
  | "state"
  | "cell"
  | "line"
  | "los"
  | "range"
  | "cooldown"
  | "perTurn"
  | "perTarget"
  | "freeCell"
  | "walkable";

/** Activa el modo Héroes en esta conexión (`YHQE1`, sprint 19). */
export interface HeroesEnableIntent {
  type: "heroesEnable";
}

/**
 * Intenciones del equipo Héroes (sprint 20). T1 fija los tipos; T3 (`YHT`) y T10 (`YHQ` y
 * comandos) las implementan en `intents/heroes.ts` y las añaden a `Intent` y a `handleIntent`.
 * Solo las usan `TeamClient`, `QuestSync` y `TeamPreparation`, siempre sobre la sesión del héroe
 * al que afectan (I8). `uuid` cumple `HERO_TEAM_UUID_RE`.
 */
export interface HeroTeamReadIntent {
  type: "heroTeamRead";
  uuid: string;
}
export interface HeroTeamQueryIntent {
  type: "heroTeamQuery";
  uuid: string;
  what: "sets" | "consumables";
}
/** `YHT|<uuid>|quests|<token>|<página>` (desviación D11: el sprint no le dio intención). */
export interface HeroTeamQuestsIntent {
  type: "heroTeamQuests";
  uuid: string;
  token: string;
  page: number;
}
/** `YHT|<uuid>|<acción>|<seq>|<args codificados>`; `seq` lo asigna el `TeamClient`. */
export interface HeroTeamActionIntent {
  type: "heroTeamAction";
  uuid: string;
  action: HeroTeamAction;
  seq: number;
  args: readonly string[];
}
/** `YHQ|<idPersonajeOrigen>|<ticket>` desde una secundaria. */
export interface HeroQuestReplayIntent {
  type: "heroQuestReplay";
  characterId: string;
  ticket: string;
}
/** `BM*|<comando>|` con la lista blanca `TEAM_COMMANDS`. */
export interface TeamCommandIntent {
  type: "teamCommand";
  command: string;
}
export type HeroTeamIntent =
  | HeroTeamReadIntent
  | HeroTeamQueryIntent
  | HeroTeamQuestsIntent
  | HeroTeamActionIntent
  | HeroQuestReplayIntent
  | TeamCommandIntent;

/**
 * Intercambio entre jugadores con los nombres del sprint 22 (subconjunto del sprint 20, T4, que
 * las implementa en `intents/exchange.ts` y las añade a `Intent`). Reglas locales: no en pelea;
 * cantidad entre 1 y la disponible; objeto con `position === -1`.
 */
/** `ER4|<mercante>`: abre la tienda de un mercante del mapa (sprint 47, H21). */
export interface OpenMerchantIntent {
  type: "openMerchant";
  actorId: number;
}
/** `EB<guid>|<cant>`: compra en la tienda de un mercante abierta. */
export interface BuyFromMerchantIntent {
  type: "buyFromMerchant";
  guid: number;
  quantity: number;
}
/** `ER6`: tienda propia. */
export interface OpenOwnStoreIntent {
  type: "openOwnStore";
}
/** `EMO+<guid>|<cant>|<precio>`: pone a la venta en la tienda propia abierta. */
export interface SellInStoreIntent {
  type: "sellInStore";
  guid: number;
  quantity: number;
  price: number;
}
/** `EMO-<guid>|<cant>`: retira de la tienda propia abierta. */
export interface RemoveFromStoreIntent {
  type: "removeFromStore";
  guid: number;
  quantity: number;
}
/** `Eq`: pide la tasa del modo mercante; `EQ` con `confirm` la paga y deja al personaje de mercante. */
export interface MerchantModeIntent {
  type: "merchantMode";
  confirm: boolean;
  /** Cierra el diálogo de la tasa sin mandar nada. */
  cancel?: boolean;
}
/** `ER15`: inventario de la montura equipada (sprint 47, H64). */
export interface OpenMountInventoryIntent {
  type: "openMountInventory";
}
/** `ER8|<actor>`: abre el botín de un recaudador del gremio (sprint 47, H22). */
export interface CollectorLootIntent {
  type: "collectorLoot";
  actorId: number;
}
/** `ER2|<actor>`: trueque con un PNJ (acción 2 del lang `npc`, sprint 47 H60). */
export interface NpcTradeIntent {
  type: "npcTrade";
  actorId: number;
}
export interface RequestTradeIntent {
  type: "requestTrade";
  playerId: number;
}
export interface AcceptTradeIntent {
  type: "acceptTrade";
}
export interface OfferItemIntent {
  type: "offerItem";
  guid: number;
  quantity: number;
}
export interface ToggleReadyIntent {
  type: "toggleReady";
}
export interface LeaveExchangeIntent {
  type: "leaveExchange";
}
/** Sprint 22 T3. `ER0|<actor>`: abrir la tienda de un PNJ. */
export interface OpenNpcShopIntent {
  type: "openNpcShop";
  actorId: number;
}
/** `EB<plantilla>|<cantidad>`: la plantilla tiene que estar en el catálogo abierto. */
export interface BuyIntent {
  type: "buy";
  templateId: number;
  quantity: number;
}
/** `ES<guid>|<cantidad>`: objeto de la bolsa, no equipado. */
export interface SellIntent {
  type: "sell";
  guid: number;
  quantity: number;
}
/** `EMO-<guid>|<cantidad>` en un intercambio con jugador (o venta a PNJ del tipo 2). */
export interface WithdrawOfferIntent {
  type: "withdrawOffer";
  guid: number;
  quantity: number;
}
/** `EMG<kamas>`: kamas ofrecidas en total (el servidor las fija, no las suma). */
export interface OfferKamasIntent {
  type: "offerKamas";
  amount: number;
}
/** `EMO+<guid>|<cantidad>` con el banco o cofre (tipo 5) abierto. */
export interface StoreItemIntent {
  type: "storeItem";
  guid: number;
  quantity: number;
}
/** `EMO-<guid>|<cantidad>` con el banco abierto; `guid` es el del banco. */
export interface TakeItemIntent {
  type: "takeItem";
  guid: number;
  quantity: number;
}
/** `EMG<n>` (guardar) o `EMG-<n>` (retirar, `amount` negativo) con el banco abierto. */
export interface StoreKamasIntent {
  type: "storeKamas";
  amount: number;
}
export type ExchangeIntent =
  | RequestTradeIntent
  | NpcTradeIntent
  | CollectorLootIntent
  | OpenMountInventoryIntent
  | OpenMerchantIntent
  | BuyFromMerchantIntent
  | OpenOwnStoreIntent
  | SellInStoreIntent
  | RemoveFromStoreIntent
  | MerchantModeIntent
  | AcceptTradeIntent
  | OfferItemIntent
  | ToggleReadyIntent
  | LeaveExchangeIntent
  | OpenNpcShopIntent
  | BuyIntent
  | SellIntent
  | WithdrawOfferIntent
  | OfferKamasIntent
  | StoreItemIntent
  | TakeItemIntent
  | StoreKamasIntent;

/** `DC<idActor>`; rechazada en pelea, con intercambio o con un diálogo abierto. */
export interface TalkToIntent {
  type: "talkTo";
  actorId: number;
}
/** `DR<pregunta>|<respuesta>`; solo respuestas ofrecidas y sin otra pendiente. */
export interface AnswerIntent {
  type: "answer";
  answerId: number;
}
/** `DV`. */
export interface LeaveDialogIntent {
  type: "leaveDialog";
}
export type DialogIntent = TalkToIntent | AnswerIntent | LeaveDialogIntent;

/** `OM<guid>|<posición>`: equipa en una posición de equipo (0 a 27, nunca -1). */
export interface EquipItemIntent {
  type: "equipItem";
  guid: number;
  position: number;
}
/** `OM<guid>|-1`: vuelve a la mochila. */
export interface UnequipItemIntent {
  type: "unequipItem";
  guid: number;
}
/** `OM<guid>|<posición>[|<cantidad>]`; la cantidad solo viaja si se da. */
export interface MoveItemIntent {
  type: "moveItem";
  guid: number;
  position: number;
  quantity?: number;
}
/** `Od<guid>|<cantidad>`. */
export interface DestroyItemIntent {
  type: "destroyItem";
  guid: number;
  quantity: number;
}
/** `OD<guid>|<cantidad>`. */
export interface DropItemIntent {
  type: "dropItem";
  guid: number;
  quantity: number;
}
/** `OU<guid>|<objetivo>|<celda>|<cantidad>`; es la única que vale en pelea. */
export interface UseItemIntent {
  type: "useItem";
  guid: number;
  targetId?: number;
  cell?: number;
  quantity: number;
}
/** Sprint 29 (T7): usa un signo de compañero de Frigost (`useItem`, `OU<guid>|||1`). */
export interface ToggleCompanionIntent {
  type: "toggleCompanion";
  guid: number;
}
export type ItemIntent =
  | EquipItemIntent
  | UnequipItemIntent
  | MoveItemIntent
  | DestroyItemIntent
  | DropItemIntent
  | UseItemIntent;

/** `FA%<nombre>`: añade un amigo por el nombre de su personaje conectado (sprint 23 T3). */
export interface AddFriendIntent {
  type: "addFriend";
  name: string;
}
/** `FA*<cuenta>`: añade un amigo por el seudónimo de su cuenta conectada. */
export interface AddFriendByAccountIntent {
  type: "addFriendByAccount";
  account: string;
}
/** `iA*<seudónimo>`: añade un enemigo por el seudónimo de su cuenta (`GameClient.java:8401-8409`). */
export interface AddEnemyByAccountIntent {
  type: "addEnemyByAccount";
  account: string;
}
/** `FD*<cuenta>` o `FD%<nombre>` (hace falta uno de los dos). */
export interface RemoveFriendIntent {
  type: "removeFriend";
  account?: string;
  name?: string;
}
/** `iA%<nombre>`. */
export interface AddEnemyIntent {
  type: "addEnemy";
  name: string;
}
/** `iD*<cuenta>` o `iD%<nombre>` (hace falta uno de los dos). */
export interface RemoveEnemyIntent {
  type: "removeEnemy";
  account?: string;
  name?: string;
}
/** `FL`. */
export interface RefreshFriendsIntent {
  type: "refreshFriends";
}
/** `iL`. */
export interface RefreshEnemiesIntent {
  type: "refreshEnemies";
}
/** `FO+` / `FO-`. */
export interface SetFriendNotifyIntent {
  type: "setFriendNotify";
  on: boolean;
}
export type FriendsIntent =
  | AddFriendIntent
  | AddFriendByAccountIntent
  | AddEnemyByAccountIntent
  | RemoveFriendIntent
  | AddEnemyIntent
  | RemoveEnemyIntent
  | RefreshFriendsIntent
  | RefreshEnemiesIntent
  | SetFriendNotifyIntent;

/** `gI<sección>`: pide una sección del gremio (sprint 23 T5). */
export interface RequestGuildInfoIntent {
  type: "requestGuildInfo";
  section: "G" | "M" | "B" | "F" | "H" | "T" | "I";
}
/** `gJR<nombre>`: requiere el derecho de invitar. */
export interface InviteToGuildIntent {
  type: "inviteToGuild";
  name: string;
}
/** `gJK<id>` de la invitación pendiente. */
export interface AcceptGuildInviteIntent {
  type: "acceptGuildInvite";
}
/** `gJE<id>` de la invitación pendiente. */
export interface RefuseGuildInviteIntent {
  type: "refuseGuildInvite";
}
/** `gK<nombre>`: expulsar; con el nombre propio es salir. */
export interface KickFromGuildIntent {
  type: "kickFromGuild";
  name: string;
}
/** `gP<id>|<rango>|<%xp>|<derechos>`. */
export interface SetMemberProfileIntent {
  type: "setMemberProfile";
  id: number;
  rank: number;
  xpPercent: number;
  rights: number;
}
/** `gEN<texto>`. */
export interface EditGuildNoteIntent {
  type: "editGuildNote";
  text: string;
}
/** `gEI<texto>`. */
export interface EditGuildAnnounceIntent {
  type: "editGuildAnnounce";
  text: string;
}
/** `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (decimal). */
export interface CreateGuildIntent {
  type: "createGuild";
  bg: number;
  bgColor: number;
  symbol: number;
  symbolColor: number;
  name: string;
}
/** `gV`: cierra el panel de creación. */
export interface CloseGuildCreateIntent {
  type: "closeGuildCreate";
}
/** `gB<p|x|o|k>`: mejora del recaudador con el derecho `BOOST` (sprint 47, H61). */
export interface GuildBoostIntent {
  type: "guildBoost";
  key: GuildBoostKey;
}
/** `gb<hechizo>`: sube un nivel un hechizo del recaudador con el derecho `BOOST` (H61). */
export interface GuildBoostSpellIntent {
  type: "guildBoostSpell";
  spellId: number;
}
/** `gf<mapa>`: ir a un cercado del gremio (sprint 49, H37). */
export interface TeleportGuildFarmIntent {
  type: "teleportGuildFarm";
  mapId: number;
}
/** `gh<casa>`: ir a una casa del gremio con derecho de teletransporte (H37). */
export interface TeleportGuildHouseIntent {
  type: "teleportGuildHouse";
  houseId: number;
}
/** `gF<id>`: retirar un recaudador con el derecho `POSPERCO` (H37). */
export interface RemoveCollectorIntent {
  type: "removeCollector";
  collectorId: number;
}
/**
 * `gH`: poner un recaudador en el mapa (sprint 53, H84; `Guild.as:86-89`, `GameClient.java:7666-7667,
 * 7926-7960`). El servidor exige diez miembros, sitio y kamas; el cliente, el derecho y el cupo.
 */
export interface PlaceCollectorIntent {
  type: "placeCollector";
}
/** `gTJ<id>` (`join: true`) o `gTV<id>`: apuntarse o dejar la defensa de un recaudador (H37). */
export interface DefendCollectorIntent {
  type: "defendCollector";
  collectorId: number;
  join: boolean;
}
/** Local: pide que la ventana del gremio se abra en una pestaña (enlace del chat). */
export interface OpenGuildTabIntent {
  type: "openGuildTab";
  tab: GuildTabName;
}
export type GuildIntent =
  | TeleportGuildFarmIntent
  | TeleportGuildHouseIntent
  | RemoveCollectorIntent
  | PlaceCollectorIntent
  | DefendCollectorIntent
  | OpenGuildTabIntent
  | RequestGuildInfoIntent
  | GuildBoostIntent
  | GuildBoostSpellIntent
  | InviteToGuildIntent
  | AcceptGuildInviteIntent
  | RefuseGuildInviteIntent
  | KickFromGuildIntent
  | SetMemberProfileIntent
  | EditGuildNoteIntent
  | EditGuildAnnounceIntent
  | CreateGuildIntent
  | CloseGuildCreateIntent;

export type Intent =
  | NavigationIntent
  | DualClassIntent
  | PrestigeIntent
  | DonationsIntent
  | LeagueIntent
  | QuestIntent
  | GladiatroolIntent
  | AchievementIntent
  | FmIntent
  | MountIntent
  | ZaapIntent
  | HdvIntent
  | GuildIntent
  | FriendsIntent
  | BoostStatIntent
  | UpgradeSpellIntent
  | DowngradeSpellIntent
  | ForgetSpellIntent
  | MoveSpellShortcutIntent
  | RemoveSpellShortcutIntent
  | SetItemShortcutIntent
  | MoveItemShortcutIntent
  | RemoveItemShortcutIntent
  | PartyInviteIntent
  | AcceptPartyIntent
  | RefusePartyIntent
  | LeavePartyIntent
  | KickFromPartyIntent
  | FollowMemberIntent
  | AllFollowIntent
  | LocatePartyIntent
  | SetJobOptionsIntent
  | FindCraftersIntent
  | SetPublicModeIntent
  | RequestCraftIntent
  | PayItemIntent
  | PayKamasIntent
  | BankCraftReadIntent
  | BankCraftMakeIntent
  | DecraftIntent
  | LoginIntent
  | SubmitNicknameIntent
  | SelectServerIntent
  | SelectCharacterIntent
  | CreateCharacterIntent
  | DeleteCharacterIntent
  | RequestRandomNameIntent
  | AdminCommandIntent
  | RequestMapIntent
  | RequestServerTimeIntent
  | UseEmoteIntent
  | UseSmileyIntent
  | SetDirectionIntent
  | FreeSoulIntent
  | AnswerMarriageIntent
  | ResetCharacterIntent
  | WhoIsIntent
  | CinematicEndIntent
  | GameBeginOkIntent
  | PlayerStateIntent
  | GmMoveIntent
  | TutorialStartIntent
  | TutorialTickIntent
  | TutorialClickIntent
  | TutorialCancelIntent
  | SwitchCharacterIntent
  | CloseDocumentIntent
  | AcceptDocumentQuestIntent
  | AttributeGiftIntent
  | ResetStatsIntent
  | IgnorePlayerIntent
  | SpouseIntent
  | ObviIntent
  | DisconnectIntent
  | MoveToIntent
  | UseObjectIntent
  | AttackGroupIntent
  | ShowTriggersIntent
  | SayIntent
  | RunCommandIntent
  | SetChannelIntent
  | ToggleChannelIntent
  | WhisperIntent
  | ReadChatTabIntent
  | ClosePrivateChatIntent
  | HeroesEnableIntent
  | HeroTeamReadIntent
  | HeroTeamQueryIntent
  | HeroTeamQuestsIntent
  | HeroTeamActionIntent
  | HeroQuestReplayIntent
  | TeamCommandIntent
  | FightIntent
  | ExchangeIntent
  | DialogIntent
  | ItemIntent
  // Sprint 29 (T7)
  | ToggleCompanionIntent
  | CraftIntent
  | HouseIntent;

/** `KK0|` en `enter`, `KK1|` en `set`: envía el código del teclado abierto (sprint 24 T5). */
export interface SubmitCodeIntent {
  type: "submitCode";
  code: string;
}
/** `KV`: cierra el teclado de código. */
export interface CloseCodeIntent {
  type: "closeCode";
}
/** `hB`: compra la casa del diálogo abierto. */
export interface BuyHouseIntent {
  type: "buyHouse";
}
/** `hS<precio>`: pone en venta la casa del diálogo abierto (1 a 2 000 000 000). */
export interface SellHouseIntent {
  type: "sellHouse";
  price: number;
}
/** `hV`: cierra el diálogo de compra o venta. */
export interface CloseHouseDialogIntent {
  type: "closeHouseDialog";
}
/** `hQ<id>`: sale de la casa (id propio) o expulsa a otro jugador. */
export interface LeaveHouseIntent {
  type: "leaveHouse";
  id: number;
}
/** `EMO+<guid>|<cantidad>`: pone ingredientes en la mesa del taller (sprint 24 T3). */
export interface AddIngredientIntent {
  type: "addIngredient";
  guid: number;
  quantity: number;
}
/** `EMO-<guid>|<cantidad>`: quita ingredientes de la mesa. */
export interface RemoveIngredientIntent {
  type: "removeIngredient";
  guid: number;
  quantity: number;
}
/** `EK`: fabrica una vez (rechazo local sin ingredientes). */
export interface CraftNowIntent {
  type: "craft";
}
/** Triturador (skill 181, sprint 48 H48): `EMO+` de cada objeto y `EK`. */
export interface DecraftIntent {
  type: "decraft";
  items: readonly { guid: number; quantity: number }[];
}
/** `EMR<n>`: fabrica `n` veces (1 a 999). */
export interface CraftRepeatIntent {
  type: "craftRepeat";
  times: number;
}
/** `EMr`: interrumpe la serie. */
export interface StopRepeatIntent {
  type: "stopRepeat";
}
/** `EL`: vuelve a poner los ingredientes de la última receta (solo con `lastRecipe`). */
export interface ReplayLastCraftIntent {
  type: "replayLastCraft";
}
export type CraftIntent =
  | AddIngredientIntent
  | RemoveIngredientIntent
  | CraftNowIntent
  | CraftRepeatIntent
  | StopRepeatIntent
  | ReplayLastCraftIntent;

/** `YFM|S`: lee o abre el taller moderno (sprint 26 T4). */
export interface FmReadIntent {
  type: "fmRead";
}
/** Elige el equipamiento (guid de `equipment`). */
export interface FmSelectObjectIntent {
  type: "fmSelectObject";
  guid: number;
}
/** Elige la runa por su plantilla (también fija el efecto de su fila). */
export interface FmSelectRuneIntent {
  type: "fmSelectRune";
  template: number;
}
/** Elige la fila de efecto sin fusionar. */
export interface FmSelectEffectIntent {
  type: "fmSelectEffect";
  effectId: number;
}
/** Pone o quita la firma (guid de una Runa de Signature del inventario). */
export interface FmSelectSignatureIntent {
  type: "fmSelectSignature";
  guid: number | null;
}
/** `YFM|C|...`: un intento con `seq` + 1. */
export interface FmAttemptIntent {
  type: "fmAttempt";
}
/** Un intento y, mientras haya existencias y la selección no cambie, los siguientes. */
export interface FmSeriesStartIntent {
  type: "fmSeriesStart";
}
/** Detiene la serie; `reason` por defecto `user` (el conductor usa `session`). */
export interface FmSeriesStopIntent {
  type: "fmSeriesStop";
  reason?: FmStopReason;
}
/** «Componentes especiales»: `YFM|X|<sesión>` y `phase: "native"`. */
export interface FmToNativeIntent {
  type: "fmToNative";
}
/** «Taller moderno»: `YFM|S` desde el taller nativo. */
export interface FmToModernIntent {
  type: "fmToModern";
}
/** `YFM|X|<sesión>` y después `EV`. */
export interface FmCloseIntent {
  type: "fmClose";
}
/** Vacía el historial (solo la vista). */
export interface FmClearHistoryIntent {
  type: "fmClearHistory";
}
/** Uso interno del conductor: reenvía el mismo `C` pendiente (una vez). */
export interface FmResendIntent {
  type: "fmResend";
}
/** Uso interno del conductor: reenvía `YFM|S` (una vez). */
export interface FmReadResendIntent {
  type: "fmReadResend";
}
/** Uso interno del conductor: el intento pendiente no tuvo respuesta; resultado incierto. */
export interface FmTimeoutIntent {
  type: "fmTimeout";
}
export type FmIntent =
  | FmReadIntent
  | FmSelectObjectIntent
  | FmSelectRuneIntent
  | FmSelectEffectIntent
  | FmSelectSignatureIntent
  | FmAttemptIntent
  | FmSeriesStartIntent
  | FmSeriesStopIntent
  | FmToNativeIntent
  | FmToModernIntent
  | FmCloseIntent
  | FmClearHistoryIntent
  | FmResendIntent
  | FmReadResendIntent
  | FmTimeoutIntent;

/**
 * `hG`, `hG+`, `hG-` o `hG<derechos>`: casa compartida con el gremio (sprint 49, H37). Solo dentro
 * de la casa propia; `rights` solo con `op: "rights"`.
 */
export interface HouseGuildIntent {
  type: "houseGuild";
  op: "state" | "share" | "unshare" | "rights";
  rights?: number;
}
export type HouseIntent =
  | HouseGuildIntent
  | SubmitCodeIntent
  | CloseCodeIntent
  | BuyHouseIntent
  | SellHouseIntent
  | CloseHouseDialogIntent
  | LeaveHouseIntent;

/** `Rr`: montar o desmontar (sprint 24 T4). */
export interface ToggleRideIntent {
  type: "toggleRide";
}
/** `Rx<porcentaje>`: XP donada a la montura, 0 a 90. */
export interface SetMountXpShareIntent {
  type: "setMountXpShare";
  percent: number;
}
/** `Rn<nombre>`: de 1 a 20 caracteres, sin `|` ni `:`. */
export interface RenameMountIntent {
  type: "renameMount";
  name: string;
}
/** `Rc`: castrar la montura equipada. */
export interface CastrateMountIntent {
  type: "castrateMount";
}
/** `Rf`: liberar la montura equipada. */
export interface FreeMountIntent {
  type: "freeMount";
}
/** `Rd<id>|<tiempo>` (propias) o `Rp<id>` (cercado): pide la descripción de una montura conocida. */
export interface DescribeMountIntent {
  type: "describeMount";
  id: number;
  time?: number;
}
/** `Er<c><id>`: `id` es el guid del certificado en `fromCertificate` y el id de la montura en el resto. */
export interface MoveStableMountIntent {
  type: "moveStableMount";
  move: "fromCertificate" | "toCertificate" | "equip" | "unequip";
  id: number;
}
/** `Efp<id>` / `Efg<id>`. */
export interface MoveParkMountIntent {
  type: "moveParkMount";
  move: "toPark" | "toStable";
  id: number;
}
/** `Rb`: compra el cercado del diálogo. */
export interface BuyParkIntent {
  type: "buyPark";
}
/** `Rs<precio>`: vende el cercado del diálogo (1 a 2 000 000 000). */
export interface SellParkIntent {
  type: "sellPark";
  price: number;
}
/** `Rv`: cierra el diálogo de compra o venta de cercado. */
export interface CloseParkDialogIntent {
  type: "closeParkDialog";
}
/** `Ro<celda>`: quitar un objeto de crianza del cercado del gremio (sprint 49, H40). */
export interface RemoveParkObjectIntent {
  type: "removeParkObject";
  cell: number;
}
export type MountIntent =
  | RemoveParkObjectIntent
  | ToggleRideIntent
  | SetMountXpShareIntent
  | RenameMountIntent
  | CastrateMountIntent
  | FreeMountIntent
  | DescribeMountIntent
  | MoveStableMountIntent
  | MoveParkMountIntent
  | BuyParkIntent
  | SellParkIntent
  | CloseParkDialogIntent
  | QuickSetIntent;

/**
 * Equipamientos rápidos (sprint 28 T3, `intents/quickSets.ts`). `index` 0 a 9, `icon` 1 a 30,
 * `name` 3 a 20 caracteres.
 */
/** `xE<n>|<icono>|<nombre>` sobre un hueco libre. */
export interface QuickSetCreateIntent {
  type: "quickSetCreate";
  index: number;
  icon: number;
  name: string;
}
/** `xE<n>|<icono>|<nombre>` sobre un conjunto existente: conserva los objetos. */
export interface QuickSetRenameIntent {
  type: "quickSetRename";
  index: number;
  icon: number;
  name: string;
}
/** `xS<n>`: guarda lo equipado. */
export interface QuickSetSaveIntent {
  type: "quickSetSave";
  index: number;
}
/** `xL<n>`: equipa. */
export interface QuickSetEquipIntent {
  type: "quickSetEquip";
  index: number;
}
/** `xD<n>`: borra. */
export interface QuickSetDeleteIntent {
  type: "quickSetDelete";
  index: number;
}
/** `OrA<position>;-<index+1>`: acceso rápido (posición 1 a 30) a un conjunto. */
export interface SetQuickSetShortcutIntent {
  type: "setQuickSetShortcut";
  position: number;
  index: number;
}
export type QuickSetIntent =
  | QuickSetCreateIntent
  | QuickSetRenameIntent
  | QuickSetSaveIntent
  | QuickSetEquipIntent
  | QuickSetDeleteIntent
  | SetQuickSetShortcutIntent;

export type IntentFailure =
  | "phase"
  | "invalid"
  | "notFound"
  | "dead"
  | "limit"
  | "notGm"
  | "unavailable"
  // Sprint 14 (movimiento)
  | "fight"
  | "noMap"
  | "busyMapChange"
  | "busy"
  | "unwalkable"
  | "noPath"
  | "tooFast"
  // Sprint 16 (chat)
  | "channelOff"
  | "selfWhisper"
  | "tooLong"
  // Sprint 27 (cola de comandos; `intents/commands.ts`)
  | "charset"
  | "length"
  // Sprint 23 (chat avanzado; `chat/rules.ts`)
  | "levelTooHigh"
  | "noParty"
  | "noGuild"
  | "noAlignment"
  // Sprint 23 (gremio; `guild/rights.ts`)
  | "noRights"
  // Sprint 17 (pelea; `docs/fight.md`, T6)
  | SpellCastFailure
  | "notMyPlace"
  | "occupied"
  | "ready"
  | "notAlly"
  | "noMp"
  | "tooSoonAfterReady"
  | "sameMap"
  | "noDuel"
  // Sprint 24 (montura)
  | "noMount"
  | "notMountable"
  // Sprint 24 (zaap)
  | "kamas"
  | "current"
  // Sprint 25 (HDV: el precio de la línea cambió tras confirmar)
  | "changed"
  // Sprint 26 (forjamagia moderna; `intents/fm.ts`)
  | "noWorkshop"
  | "selection"
  | "exhausted"
  | "uncertain"
  | "locked"
  | "nativeBusy"
  | "jobLevel"
  // Sprint 21 (ficha y grimorio)
  | "noCapital"
  | "noSpellPoints"
  | "slot"
  | "level"
  | "spellLevel"
  | "maxLevel"
  // Sprint 29 (puerta de salida de Gladiatrool; `session/outboundGate.ts`)
  | "gladiatroolPending";
/**
 * `moved: false` = el clic cuenta como hecho pero no hubo nada que mover (camino vacío).
 * `queued: true` = aceptada y en cola (`passTurn` con acuses o lanzamiento abiertos, sprint 17).
 */
export type IntentResult =
  | { ok: true; moved?: boolean; cells?: readonly number[]; queued?: boolean }
  | { ok: false; reason: IntentFailure };

export interface IntentOutcome {
  result: IntentResult;
  state: SessionState;
  effects: Effect[];
}
