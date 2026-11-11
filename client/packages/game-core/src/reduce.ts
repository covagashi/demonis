/**
 * `reduce` raíz de la sesión (C4): delega por familia de paquete en `reducers/*`. Puro; nunca
 * muta y devuelve el mismo objeto si el paquete no cambia nada (`unknown`, `malformed` y todo
 * lo que no esté en la tabla del sprint 04 incluidos). Las respuestas automáticas están en
 * `session/autoReplies.ts` y los eventos del enlace en `session/link.ts`.
 */

import type { ServerPacket } from "@dc/protocol";

import {
  clearActorsOnNewMap,
  reduceActorDirection,
  reduceActorList,
} from "./actors/reducer";
import { reduceChat } from "./chat/reducer";
import { reduceDuel, reduceFightAction } from "./fight/actions";
import { reduceControl } from "./fight/control";
import { reduceFightPacket, syncFightersFromActorList } from "./fight/reducer";
import {
  clearEndedFight,
  noteFightEnergy,
  reduceFightEnd,
} from "./fight/result";
import { reduceMoveAction, reduceNoop } from "./movement/reducer";
import { reduceAccount } from "./reducers/account";
import { reduceCharacter, reduceRestrictions } from "./reducers/character";
import {
  reduceDialogCreate,
  reduceDialogLeave,
  reduceDialogQuestion,
} from "./reducers/dialog";
import {
  clearFinishedExchange,
  reduceExchangeCreate,
  reduceExchangeDistantMove,
  reduceExchangeLeave,
  reduceExchangeList,
  reduceExchangeLocalMove,
  reduceExchangeReady,
  reduceExchangeRequest,
  reduceExchangeRequestError,
  reduceExchangeShopResult,
  reduceExchangeStorageMove,
} from "./reducers/exchange";
import { reduceGameBegin } from "./reducers/gameBegin";
import { reduceGmConsole, reduceWhoIs } from "./reducers/gm";
import { reduceGuild } from "./reducers/guild";
import {
  reduceHdvHistory,
  reduceHdvInfo,
  reduceHdvItemSet,
  reduceHdvLines,
  reduceHdvLineUpdate,
  reduceHdvMarket,
  reduceHdvOfferAdded,
  reduceHdvOfferRemoved,
  reduceHdvOffers,
  reduceHdvPrice,
  reduceHdvSearch,
  reduceHdvTemplates,
  reduceHdvTemplateUpdate,
} from "./reducers/hdv";
import {
  reduceHeroQuestTicket,
  reduceHeroTeamReply,
} from "./reducers/heroTeam";
import {
  reduceItemShortcutAdded,
  reduceItemShortcutRemoved,
  reduceLevelUp,
  reducePods,
  reduceRegenStart,
  reduceRegenStop,
  reduceSpellBoost,
  reduceSpellForget,
  reduceSpellList,
  reduceSpellMoved,
  reduceSpellRemoved,
  reduceSpellUpgradeError,
  reduceSpellUpgradeOk,
  reduceStatsFull,
} from "./reducers/hud";
import {
  reduceItemAddError,
  reduceItemDeleteError,
  reduceItemMove,
  reduceItemQuantity,
  reduceItemRemove,
  reduceItemSet,
  reduceItemSetBonus,
  reduceItemTool,
} from "./reducers/inventory";
import {
  reduceJobLevel,
  reduceJobOptions,
  reduceJobSkills,
  reduceJobXp,
} from "./reducers/jobs";
import {
  reduceMapData,
  reduceMapDataFull,
  reduceMapLoaded,
  reduceMapObjectFrames,
} from "./reducers/map";
import {
  clearMapSceneOnNewMap,
  reduceActorAccessories,
  reduceActorEmote,
  reduceCellMark,
  reduceExternalFrames,
  reduceFightDetails,
  reduceFightFlagAdd,
  reduceFightFlagRemove,
  reduceFightList,
  reduceFightTeam,
  reduceGroundObjects,
} from "./reducers/mapScene";
import {
  clearParkOnNewMap,
  reduceMountDescription,
  reduceMountEquipped,
  reduceMountName,
  reduceMountPark,
  reduceMountParkClose,
  reduceMountParkSale,
  reduceMountRide,
  reduceMountXp,
  reduceParkCreate,
  reduceParkMove,
  reduceStableMove,
} from "./reducers/mount";
import {
  reduceInfoHighlight,
  reduceInfoPhoenix,
  reducePartyCreate,
  reducePartyFollow,
  reducePartyInvite,
  reducePartyLeader,
  reducePartyLeave,
  reducePartyMembers,
  reducePartyRefused,
} from "./reducers/party";
import { reduceFriendConnect, reduceSocial } from "./reducers/social";
import {
  reduceZaapClose,
  reduceZaapError,
  reduceZaapiList,
  reduceZaapList,
  reduceZaapMapChange,
} from "./reducers/zaap";
import { reduceSwitchCharacter } from "./session/switchCharacter";
import { reduceAchievements } from "./state/achievements";
import { reduceCraftAndHarvest } from "./state/craft";
import { reduceCrafters } from "./state/crafters";
import { reduceDonations } from "./state/donations";
import { reduceDualClass } from "./state/dualClass";
import { reduceFm } from "./state/fm";
import { reduceGladiatrool } from "./state/gladiatrool";
import { reduceGladiatroolOpen } from "./state/gladiatroolOpen";
import { clearHousesOnNewMap, reduceHouse } from "./state/house";
import { reduceLeague } from "./state/league";
import { reduceNavigation } from "./state/navigation";
import { reducePrestige } from "./state/prestige";
import { reduceQuests } from "./state/quests";
import {
  reduceQuickSet,
  reduceQuickSetsLegacy,
  reduceQuickSetText,
} from "./state/quickSets";
import { reduceSecureCraft } from "./state/secureCraft";
import { reduceServerTime } from "./state/serverTime";
import type { SessionState } from "./state/types";
import { reduceWorldEntry } from "./state/worldEntry";
import { tutorialLoading } from "./tutorial/engine";

function reducePacket(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  switch (packet.kind) {
    case "login.queue":
    case "login.error":
    case "login.ok":
    case "login.servers":
    case "login.serverCharacters":
    case "login.serverError":
    case "login.gameServer":
    case "account.nickname":
    case "account.community":
    case "account.secretQuestion":
    case "account.randomName":
    case "account.gifts":
    case "account.giftDone":
    case "account.ticketAccepted":
    case "account.ticketRejected":
    case "char.list":
    case "char.created":
    case "char.createError":
    case "char.deleteError":
    case "char.selectError":
      return reduceAccount(state, packet);
    case "char.selected": {
      // `JS`/`JX`/`JO` llegan justo después de `ASK` (client/Player.java:2428-2437).
      const next = reduceCharacter(state, packet);
      return next === state ? state : { ...next, jobs: { list: [] } };
    }
    case "job.skills":
      return reduceJobSkills(state, packet);
    case "job.xp":
      return reduceJobXp(state, packet);
    case "job.options":
      return reduceJobOptions(state, packet);
    case "job.level":
      return reduceJobLevel(state, packet);
    case "account.restrictions":
      return reduceRestrictions(state, packet);
    case "map.data": {
      const cleared = clearEndedFight(state);
      return clearMapSceneOnNewMap(
        clearParkOnNewMap(
          clearHousesOnNewMap(
            clearActorsOnNewMap(
              cleared,
              reduceZaapMapChange(reduceMapData(cleared, packet)),
            ),
          ),
        ),
      );
    }
    case "map.dataFull":
      return reduceMapDataFull(state, packet);
    case "map.objectFrames":
      return reduceMapObjectFrames(state, packet);
    case "map.loaded":
      return reduceMapLoaded(state);
    case "actor.list":
      return state.fight === null
        ? reduceActorList(state, packet)
        : syncFightersFromActorList(reduceActorList(state, packet), packet);
    case "actor.direction":
      return reduceActorDirection(state, packet);
    case "actor.accessories":
      return reduceActorAccessories(state, packet);
    case "actor.emote":
      return reduceActorEmote(state, packet);
    case "map.fightFlagAdd":
      return reduceFightFlagAdd(state, packet);
    case "fight.list":
      return reduceFightList(state, packet);
    case "fight.details":
      return reduceFightDetails(state, packet);
    case "map.fightFlagRemove":
      return reduceFightFlagRemove(state, packet);
    case "map.fightTeam":
      return reduceFightTeam(state, packet);
    case "map.externalFrames":
      return reduceExternalFrames(state, packet);
    // `AC`: el Flash no lo atiende; lo que cambia llega con `SL`, `As` y `GM` (sprint 52).
    case "char.classChanged":
      return state;
    case "map.groundObjects":
      return reduceGroundObjects(state, packet);
    case "map.cellMark":
      return reduceCellMark(state, packet, now);
    case "move.action":
      return state.fight === null
        ? reduceDuel(reduceMoveAction(state, packet, now), packet)
        : reduceFightAction(state, packet, now, reduce);
    case "stats.full":
      return reduceStatsFull(state, packet, now);
    case "stats.levelUp":
      return reduceLevelUp(state, packet);
    case "spell.upgradeOk":
      return reduceSpellUpgradeOk(state, packet);
    case "spell.boost":
      return reduceSpellBoost(state, packet);
    case "spell.upgradeError":
      return reduceSpellUpgradeError(state);
    case "spell.forget":
      return reduceSpellForget(state, packet);
    case "basic.console":
      return reduceGmConsole(state, packet, now);
    case "basic.whois":
      return reduceWhoIs(state, packet, now);
    case "tutorial.create":
      return tutorialLoading(state, packet.key, packet.id, now);
    case "tutorial.gameBegin":
      return reduceGameBegin(state);
    case "document.open":
      return { ...state, world: { ...state.world, document: packet.key } };
    case "document.close":
      return state.world.document === null
        ? state
        : { ...state, world: { ...state.world, document: null } };
    case "stats.regenStart":
      return reduceRegenStart(state, packet, now);
    case "stats.regenStop":
      return reduceRegenStop(state, packet, now);
    case "inventory.pods":
      return reducePods(state, packet);
    case "spell.list":
      return reduceSpellList(state, packet);
    case "spell.moved":
      return reduceSpellMoved(state, packet);
    case "spell.removed":
      return reduceSpellRemoved(state, packet);
    case "item.shortcutAdded":
      return reduceItemShortcutAdded(state, packet);
    case "item.shortcutRemoved":
      return reduceItemShortcutRemoved(state, packet);
    case "info.message":
      return reduceHdvInfo(
        reduceFriendConnect(
          noteFightEnergy(reduceChat(state, packet, now), packet),
          packet.entries,
        ),
        packet,
      );
    case "chat.server":
      return reduceQuickSetText(reduceChat(state, packet, now), packet.html);
    case "chat.message":
    case "chat.smiley":
    case "chat.error":
    case "chat.channels":
    case "info.server":
    case "info.compass":
      return reduceChat(state, packet, now);
    case "fight.end":
      return reduceFightEnd(state, packet, now);
    case "fight.join":
    case "fight.option":
    case "fight.places":
    case "fight.positions":
    case "fight.positionError":
    case "fight.ready":
    case "fight.start":
    case "fight.turnList":
    case "fight.turnStart":
    case "fight.turnEnd":
    case "fight.turnReady":
    case "fight.turnStats":
    case "fight.actionsStart":
    case "fight.actionsEnd":
    case "fight.effect":
    case "fight.challenge":
    case "fight.challengeResult":
    case "fight.zone":
    case "fight.leave":
    case "fight.closedNotice":
    case "map.cellOverride":
      return reduceFightPacket(state, packet, now);
    case "account.playedId":
    case "account.leaderInfo":
    case "spell.cooldown":
    case "spell.launchedCooldown":
    case "spell.option":
    case "demonis.controllableSummons":
      return reduceControl(state, packet, now);
    case "heroes.team":
      return reduceHeroTeamReply(state, packet, now);
    case "heroes.questTicket":
      return reduceHeroQuestTicket(state, packet, now);
    case "item.add":
    case "item.change":
      return reduceItemSet(state, packet);
    case "item.remove":
      return reduceItemRemove(state, packet);
    case "item.quantity":
      return reduceItemQuantity(state, packet);
    case "item.move":
      return reduceItemMove(state, packet);
    case "item.addError":
      return reduceItemAddError(state, packet);
    case "item.deleteError":
      return reduceItemDeleteError(state);
    case "item.tool":
      return reduceItemTool(state, packet);
    case "item.setBonus":
      return reduceItemSetBonus(state, packet);
    case "item.quickSet":
      return reduceQuickSet(state, packet);
    case "item.quickSetsLegacy":
      return reduceQuickSetsLegacy(state, packet);
    case "party.invite":
      return reducePartyInvite(state, packet);
    case "party.create":
      return reducePartyCreate(state, packet);
    case "party.leader":
      return reducePartyLeader(state, packet);
    case "party.members":
      return reducePartyMembers(state, packet);
    case "party.refused":
      return reducePartyRefused(state);
    case "party.leave":
      return reducePartyLeave(state);
    case "party.follow":
      return reducePartyFollow(state, packet);
    case "info.highlight":
      return reduceInfoHighlight(state, packet);
    case "info.phoenix":
      return reduceInfoPhoenix(state, packet);
    case "friends.list":
    case "friends.add":
    case "friends.addError":
    case "friends.remove":
    case "friends.removeError":
    case "friends.spouse":
    case "friends.notify":
    case "friends.enemyList":
    case "friends.enemyAdd":
    case "friends.enemyAddError":
    case "friends.enemyRemove":
    case "friends.enemyRemoveError":
      return reduceSocial(state, packet);
    case "guild.createOpen":
    case "guild.createClose":
    case "guild.createResult":
    case "guild.stats":
    case "guild.info":
    case "guild.announce":
    case "guild.members":
    case "guild.boosts":
    case "guild.farms":
    case "guild.houses":
    case "guild.collectors":
    case "guild.collectorAttack":
    case "guild.collectorDefense":
    case "guild.collectorEvent":
    case "guild.collectorAlert":
    case "guild.openTab":
    case "guild.inviteResult":
    case "guild.invited":
    case "guild.joined":
    case "guild.kick":
      return reduceGuild(state, packet, now);
    case "house.properties":
    case "house.owned":
    case "house.saleDialog":
    case "house.saleSet":
    case "house.close":
    case "house.guild":
    case "house.code":
      return reduceHouse(state, packet);
    case "exchange.request":
      return reduceExchangeRequest(state, packet);
    case "exchange.requestError":
      return reduceExchangeRequestError(state, packet);
    case "exchange.create":
      return reduceParkCreate(reduceExchangeCreate(state, packet), packet);
    case "mount.equipped":
      return reduceMountEquipped(state, packet);
    case "mount.description":
      return reduceMountDescription(state, packet);
    case "mount.ride":
      return reduceMountRide(state, packet);
    case "mount.xp":
      return reduceMountXp(state, packet);
    case "mount.name":
      return reduceMountName(state, packet);
    case "mount.park":
      return reduceMountPark(state, packet);
    case "mount.parkSale":
      return reduceMountParkSale(state, packet);
    case "mount.parkClose":
      return reduceMountParkClose(state);
    case "exchange.stableMove":
      return reduceStableMove(state, packet);
    case "exchange.parkMove":
      return reduceParkMove(state, packet);
    case "exchange.localMove":
      return reduceExchangeLocalMove(state, packet);
    case "exchange.distantMove":
      return reduceExchangeDistantMove(state, packet);
    case "exchange.ready":
      return reduceExchangeReady(state, packet);
    case "exchange.leave":
      return reduceExchangeLeave(state, packet);
    case "exchange.list":
      return reduceExchangeList(state, packet);
    case "exchange.merchantTax":
      return { ...state, world: { ...state.world, merchantTax: packet.tax } };
    case "exchange.mountPods":
      return state.exchange === null
        ? state
        : {
            ...state,
            exchange: {
              ...state.exchange,
              mountPods: { pods: packet.pods, max: packet.max },
            },
          };
    case "exchange.storageMove":
      return reduceExchangeStorageMove(state, packet);
    case "exchange.buyOk":
    case "exchange.buyError":
    case "exchange.sellOk":
    case "exchange.sellError":
      return reduceExchangeShopResult(state, packet);
    case "exchange.hdvTemplates":
      return reduceHdvTemplates(state, packet);
    case "exchange.hdvLines":
      return reduceHdvLines(state, packet);
    case "exchange.hdvPrice":
      return reduceHdvPrice(state, packet);
    case "exchange.hdvLineUpdate":
      return reduceHdvLineUpdate(state, packet);
    case "exchange.hdvTemplateUpdate":
      return reduceHdvTemplateUpdate(state, packet);
    case "exchange.hdvSearch":
      return reduceHdvSearch(state, packet);
    case "exchange.hdvOffers":
      return reduceHdvOffers(state, packet);
    case "exchange.hdvOfferAdded":
      return reduceHdvOfferAdded(state, packet);
    case "exchange.hdvOfferRemoved":
      return reduceHdvOfferRemoved(state, packet);
    case "demonis.hdvHistory":
      return reduceHdvHistory(state, packet, now);
    case "demonis.hdvMarket":
      return reduceHdvMarket(state, packet, now);
    case "demonis.itemSet":
      return reduceHdvItemSet(state, packet, now);
    case "dialog.create":
      return reduceDialogCreate(state, packet);
    case "dialog.question":
      return reduceDialogQuestion(state, packet);
    case "dialog.leave":
      return reduceDialogLeave(state);
    case "zaap.list":
      return reduceZaapList(state, packet);
    case "zaap.zaapiList":
      return reduceZaapiList(state, packet);
    case "zaap.close":
      return reduceZaapClose(state, "zaap");
    case "zaap.zaapiClose":
      return reduceZaapClose(state, "zaapi");
    case "zaap.error":
      return reduceZaapError(state);
    case "basic.noop":
      return reduceNoop(state);
    default:
      return state;
  }
}

/**
 * `reduce` raíz. Antes de cada paquete borra el intercambio que ya dejó un resultado (`EV`,
 * `EVa`, `ERE` sin intercambio): vive exactamente un paquete (`docs/heroes.md` §13.5).
 */
export function reduce(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  // Gladiatrool va fuera del todo: necesita el estado previo (el `BN` esperado lo descuenta el
  // reducer del movimiento).
  // Detrás, la regla de apertura de la ventana (sprint 29 T10), que solo mira el paquete.
  // Cambio de personaje (`HS<ticket>`): la sesión entera vuelve al login, sin pasar por el resto.
  if (packet.kind === "basic.switchTicket") {
    return reduceSwitchCharacter(state, packet);
  }
  const start =
    packet.kind === "login.hello"
      ? reduceSwitchCharacter(state, packet)
      : state;
  return reduceGladiatroolOpen(
    reduceGladiatrool(reduceBase(start, packet, now), start, packet, now),
    packet,
    now,
  );
}

function reduceBase(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  // El taller moderno va antes que el nativo: este último consulta su `phase` (sprint 26 T4).
  // Diario de misiones (sprint 29 T2) y navegación (sprint 29 T3): bloques propios, tras el resto.
  const base = reduceNavigation(
    reduceCraftAndHarvest(
      reducePrestige(
        reduceDualClass(
          reduceAchievements(
            reduceFm(
              reducePacket(clearFinishedExchange(state), packet, now),
              packet,
              now,
            ),
            packet,
          ),
          packet,
        ),
        packet,
      ),
      packet,
      now,
    ),
    packet,
    now,
  );
  // Hora del servidor (sprint 30 T8): el desfase de `BT` con el `Clock`.
  // Tienda de puntos y apoyo (sprint 42): al final, no toca nada de lo anterior.
  // Kolizeum con fantasmas y liga (sprints 44 y 45): igual, solo mira los `YKZ|*`.
  return reduceLeague(
    reduceDonations(
      reduceServerTime(
        reduceCrafters(
          reduceWorldEntry(
            reduceSecureCraft(reduceQuests(base, packet), packet),
            packet,
          ),
          packet,
          now,
        ),
        packet,
        now,
      ),
      packet,
    ),
    packet,
    now,
  );
}
