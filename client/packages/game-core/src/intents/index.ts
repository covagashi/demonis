/**
 * Intenciones del núcleo de sesión: la única puerta de salida de paquetes (C4). Este sprint
 * cubre login, personaje y comandos admin; cada sprint posterior añade su familia aquí.
 */

import { toggleCompanionIntent } from "../frigost/companions";
import { EMPTY_LANG, type LangData } from "../lang/types";
import type { SessionState } from "../state/types";
import {
  attributeGiftIntent,
  createCharacterIntent,
  deleteCharacterIntent,
  requestRandomNameIntent,
  selectCharacterIntent,
} from "./account";
import {
  achievementClaimAllIntent,
  achievementClaimIntent,
  achievementDetailIntent,
  achievementPinnedRefreshIntent,
  achievementRewardsIntent,
  achievementsListIntent,
  achievementsOpenIntent,
} from "./achievements";
import { bankCraftMakeIntent, bankCraftReadIntent } from "./bankCraft";
import {
  acceptDocumentQuestIntent,
  adminCommandIntent,
  closeDocumentIntent,
  ignorePlayerIntent,
  requestMapIntent,
  requestServerTimeIntent,
  spouseIntent,
  switchCharacterIntent,
  useEmoteIntent,
  useSmileyIntent,
} from "./basic";
import {
  boostStatIntent,
  downgradeSpellIntent,
  forgetSpellIntent,
  resetStatsIntent,
  upgradeSpellIntent,
} from "./character";
import {
  closePrivateChatIntent,
  readChatTabIntent,
  sayIntent,
  setChannelIntent,
  whisperIntent,
} from "./chat";
import { runCommandIntent } from "./commands";
import {
  addIngredientIntent,
  craftIntent,
  craftRepeatIntent,
  decraftIntent,
  removeIngredientIntent,
  replayLastCraftIntent,
  stopRepeatIntent,
} from "./craft";
import { answerIntent, leaveDialogIntent, talkToIntent } from "./dialog";
import { pointsShopBuyIntent, pointsShopOpenIntent } from "./donations";
import {
  dualClassChooseIntent,
  dualClassQueryIntent,
  dualClassRemoveIntent,
} from "./dualClass";
import {
  acceptTradeIntent,
  buyFromMerchantIntent,
  buyIntent,
  collectorLootIntent,
  leaveExchangeIntent,
  merchantModeIntent,
  npcTradeIntent,
  offerItemIntent,
  offerKamasIntent,
  openMerchantIntent,
  openMountInventoryIntent,
  openNpcShopIntent,
  openOwnStoreIntent,
  removeFromStoreIntent,
  requestTradeIntent,
  sellInStoreIntent,
  sellIntent,
  storeItemIntent,
  storeKamasIntent,
  takeItemIntent,
  toggleReadyIntent,
  withdrawOfferIntent,
} from "./exchange";
import {
  acceptChallengeIntent,
  attackCollectorIntent,
  castSpellIntent,
  challengePlayerIntent,
  fightChallengeTargetIntent,
  fightDetailsIntent,
  fightMoveControlledIntent,
  fightMoveIntent,
  fightOptionIntent,
  fightPlaceIntent,
  fightReadyIntent,
  fightShowCellIntent,
  fightSwapIntent,
  joinFightIntent,
  kickFromFightIntent,
  leaveFightIntent,
  listFightsIntent,
  passTurnIntent,
  refuseChallengeIntent,
  weaponAttackIntent,
} from "./fight";
import {
  fmAttemptIntent,
  fmClearHistoryIntent,
  fmCloseIntent,
  fmReadIntent,
  fmReadResendIntent,
  fmResendIntent,
  fmSelectEffectIntent,
  fmSelectObjectIntent,
  fmSelectRuneIntent,
  fmSelectSignatureIntent,
  fmSeriesStartIntent,
  fmSeriesStopIntent,
  fmTimeoutIntent,
  fmToModernIntent,
  fmToNativeIntent,
} from "./fm";
import {
  addEnemyByAccountIntent,
  addEnemyIntent,
  addFriendByAccountIntent,
  addFriendIntent,
  refreshEnemiesIntent,
  refreshFriendsIntent,
  removeEnemyIntent,
  removeFriendIntent,
  setFriendNotifyIntent,
} from "./friends";
import { searchSpotIntent } from "./frigost";
import {
  gladiaActionIntent,
  gladiaExitIntent,
  gladiaViewIntent,
} from "./gladiatrool";
import {
  acceptGuildInviteIntent,
  closeGuildCreateIntent,
  createGuildIntent,
  defendCollectorIntent,
  editGuildAnnounceIntent,
  editGuildNoteIntent,
  guildBoostIntent,
  guildBoostSpellIntent,
  inviteToGuildIntent,
  kickFromGuildIntent,
  openGuildTabIntent,
  placeCollectorIntent,
  refuseGuildInviteIntent,
  removeCollectorIntent,
  requestGuildInfoIntent,
  setMemberProfileIntent,
  teleportGuildFarmIntent,
  teleportGuildHouseIntent,
} from "./guild";
import {
  hdvBuyIntent,
  hdvHistoryPageIntent,
  hdvMarketQueryIntent,
  hdvOpenTypeIntent,
  hdvSalesQueryIntent,
  hdvSearchIntent,
  hdvSelectIntent,
  hdvSellIntent,
  hdvSwitchModeIntent,
  hdvWithdrawIntent,
} from "./hdv";
import {
  heroesEnableIntent,
  heroQuestReplayIntent,
  heroTeamActionIntent,
  heroTeamQueryIntent,
  heroTeamQuestsIntent,
  heroTeamReadIntent,
  teamCommandIntent,
} from "./heroes";
import {
  buyHouseIntent,
  closeCodeIntent,
  closeHouseDialogIntent,
  houseGuildIntent,
  leaveHouseIntent,
  sellHouseIntent,
  submitCodeIntent,
} from "./house";
import {
  destroyItemIntent,
  dropItemIntent,
  equipItemIntent,
  moveItemIntent,
  obviIntent,
  unequipItemIntent,
  useItemIntent,
} from "./item";
import {
  findCraftersIntent,
  setJobOptionsIntent,
  setPublicModeIntent,
} from "./job";
import {
  leagueConfigureIntent,
  leagueInfoIntent,
  leagueJoinIntent,
  leagueLeaveIntent,
  leagueProfileIntent,
  leagueRankingIntent,
} from "./league";
import {
  disconnectIntent,
  loginIntent,
  selectServerIntent,
  submitNicknameIntent,
} from "./login";
import {
  answerMarriageIntent,
  cinematicEndIntent,
  freeSoulIntent,
  gameBeginOkIntent,
  gmMoveIntent,
  playerStateIntent,
  resetCharacterIntent,
  setDirectionIntent,
  whoIsIntent,
} from "./minor";
import {
  buyParkIntent,
  castrateMountIntent,
  closeParkDialogIntent,
  describeMountIntent,
  freeMountIntent,
  moveParkMountIntent,
  moveStableMountIntent,
  removeParkObjectIntent,
  renameMountIntent,
  sellParkIntent,
  setMountXpShareIntent,
  toggleRideIntent,
} from "./mount";
import {
  attackGroupIntent,
  moveToIntent,
  showTriggersIntent,
  useObjectIntent,
} from "./move";
import {
  autopilotCancelIntent,
  autopilotToIntent,
  edgeGoIntent,
  edgeQueryIntent,
} from "./navigation";
import {
  acceptPartyIntent,
  allFollowIntent,
  followMemberIntent,
  kickFromPartyIntent,
  leavePartyIntent,
  locatePartyIntent,
  partyInviteIntent,
  refusePartyIntent,
} from "./party";
import { prestigeOpenIntent, prestigeRefreshIntent } from "./prestige";
import {
  questDetailIntent,
  questsCloseIntent,
  questsOpenIntent,
  questsRefreshIntent,
} from "./quests";
import {
  quickSetCreateIntent,
  quickSetDeleteIntent,
  quickSetEquipIntent,
  quickSetRenameIntent,
  quickSetSaveIntent,
  setQuickSetShortcutIntent,
} from "./quickSets";
import {
  payItemIntent,
  payKamasIntent,
  requestCraftIntent,
} from "./secureCraft";
import {
  moveItemShortcutIntent,
  moveSpellShortcutIntent,
  removeItemShortcutIntent,
  removeSpellShortcutIntent,
  setItemShortcutIntent,
} from "./shortcuts";
import {
  tutorialCancelIntent,
  tutorialClickIntent,
  tutorialStartIntent,
  tutorialTickIntent,
} from "./tutorial";
import type { Intent, IntentOutcome } from "./types";
import { closeZaapIntent, useZaapIntent, useZaapiIntent } from "./zaap";

export type {
  AcceptChallengeIntent,
  AcceptGuildInviteIntent,
  AcceptPartyIntent,
  AcceptTradeIntent,
  AddEnemyByAccountIntent,
  AddEnemyIntent,
  AddFriendByAccountIntent,
  AddFriendIntent,
  AddIngredientIntent,
  AdminCommandIntent,
  AllFollowIntent,
  AnswerIntent,
  AttackGroupIntent,
  BoostStatIntent,
  BuyHouseIntent,
  BuyIntent,
  BuyParkIntent,
  CastrateMountIntent,
  CastSpellIntent,
  ChallengePlayerIntent,
  CloseCodeIntent,
  CloseGuildCreateIntent,
  CloseHouseDialogIntent,
  CloseParkDialogIntent,
  ClosePrivateChatIntent,
  CloseZaapIntent,
  CraftIntent,
  CraftNowIntent,
  CraftRepeatIntent,
  CreateCharacterIntent,
  CreateGuildIntent,
  DefendCollectorIntent,
  DeleteCharacterIntent,
  DescribeMountIntent,
  DestroyItemIntent,
  DialogIntent,
  DisconnectIntent,
  DowngradeSpellIntent,
  DropItemIntent,
  EditGuildAnnounceIntent,
  EditGuildNoteIntent,
  EquipItemIntent,
  ExchangeIntent,
  FightIntent,
  FightMoveControlledIntent,
  FightMoveIntent,
  FightPlaceIntent,
  FightReadyIntent,
  FightSwapIntent,
  FollowMemberIntent,
  FreeMountIntent,
  FriendsIntent,
  GuildBoostIntent,
  GuildBoostSpellIntent,
  GuildIntent,
  HdvBuyIntent,
  HdvHistoryPageIntent,
  HdvIntent,
  HdvMarketQueryIntent,
  HdvOpenTypeIntent,
  HdvSalesQueryIntent,
  HdvSearchIntent,
  HdvSelectIntent,
  HdvSellIntent,
  HdvSwitchModeIntent,
  HdvWithdrawIntent,
  HeroesEnableIntent,
  HeroQuestReplayIntent,
  HeroTeamActionIntent,
  HeroTeamIntent,
  HeroTeamQueryIntent,
  HeroTeamQuestsIntent,
  HeroTeamReadIntent,
  HouseGuildIntent,
  HouseIntent,
  Intent,
  IntentFailure,
  IntentOutcome,
  IntentResult,
  InviteToGuildIntent,
  ItemIntent,
  KickFromFightIntent,
  KickFromGuildIntent,
  KickFromPartyIntent,
  LeaveDialogIntent,
  LeaveExchangeIntent,
  LeaveFightIntent,
  LeaveHouseIntent,
  LeavePartyIntent,
  LocatePartyIntent,
  LoginIntent,
  MountIntent,
  MoveItemIntent,
  MoveItemShortcutIntent,
  MoveParkMountIntent,
  MoveSpellShortcutIntent,
  MoveStableMountIntent,
  MoveToIntent,
  OfferItemIntent,
  OfferKamasIntent,
  OpenGuildTabIntent,
  OpenNpcShopIntent,
  PartyInviteIntent,
  PassTurnIntent,
  PlaceCollectorIntent,
  QuickSetCreateIntent,
  QuickSetDeleteIntent,
  QuickSetEquipIntent,
  QuickSetIntent,
  QuickSetRenameIntent,
  QuickSetSaveIntent,
  ReadChatTabIntent,
  RefreshEnemiesIntent,
  RefreshFriendsIntent,
  RefuseChallengeIntent,
  RefuseGuildInviteIntent,
  RefusePartyIntent,
  RemoveCollectorIntent,
  RemoveEnemyIntent,
  RemoveFriendIntent,
  RemoveIngredientIntent,
  RemoveItemShortcutIntent,
  RemoveParkObjectIntent,
  RemoveSpellShortcutIntent,
  RenameMountIntent,
  ReplayLastCraftIntent,
  RequestGuildInfoIntent,
  RequestMapIntent,
  RequestRandomNameIntent,
  RequestServerTimeIntent,
  RequestTradeIntent,
  SayIntent,
  SelectCharacterIntent,
  SelectServerIntent,
  SellHouseIntent,
  SellIntent,
  SellParkIntent,
  SetChannelIntent,
  SetFriendNotifyIntent,
  SetItemShortcutIntent,
  SetJobOptionsIntent,
  SetMemberProfileIntent,
  SetMountXpShareIntent,
  SetQuickSetShortcutIntent,
  ShowTriggersIntent,
  StopRepeatIntent,
  StoreItemIntent,
  StoreKamasIntent,
  SubmitCodeIntent,
  SubmitNicknameIntent,
  TakeItemIntent,
  TalkToIntent,
  TeamCommandIntent,
  TeleportGuildFarmIntent,
  TeleportGuildHouseIntent,
  ToggleChannelIntent,
  ToggleReadyIntent,
  ToggleRideIntent,
  UnequipItemIntent,
  UpgradeSpellIntent,
  UseItemIntent,
  UseObjectIntent,
  UseZaapIntent,
  UseZaapiIntent,
  WeaponAttackIntent,
  WhisperIntent,
  WithdrawOfferIntent,
  ZaapIntent,
} from "./types";

/**
 * Registro de intenciones: una clave por cada `type` de `Intent` (el compilador exige que estén
 * todas). `AVAILABLE_INTENTS` es lo que usa `buildActorMenu` para saber qué entradas pueden
 * llevar una intención y cuáles quedan deshabilitadas hasta que otro sprint la añada.
 */
const INTENT_REGISTRY: Record<Intent["type"], true> = {
  toggleRide: true,
  setMountXpShare: true,
  renameMount: true,
  castrateMount: true,
  freeMount: true,
  describeMount: true,
  moveStableMount: true,
  moveParkMount: true,
  buyPark: true,
  sellPark: true,
  closeParkDialog: true,
  quickSetCreate: true,
  quickSetRename: true,
  quickSetSave: true,
  quickSetEquip: true,
  quickSetDelete: true,
  setQuickSetShortcut: true,
  addIngredient: true,
  removeIngredient: true,
  craft: true,
  craftRepeat: true,
  stopRepeat: true,
  replayLastCraft: true,
  useZaap: true,
  useZaapi: true,
  closeZaap: true,
  fmRead: true,
  fmReadResend: true,
  fmSelectObject: true,
  fmSelectRune: true,
  fmSelectEffect: true,
  fmSelectSignature: true,
  fmAttempt: true,
  fmSeriesStart: true,
  fmSeriesStop: true,
  fmResend: true,
  fmTimeout: true,
  fmToNative: true,
  fmToModern: true,
  fmClose: true,
  fmClearHistory: true,
  hdvOpenType: true,
  hdvSelect: true,
  hdvBuy: true,
  hdvSearch: true,
  hdvSell: true,
  hdvSwitchMode: true,
  hdvWithdraw: true,
  hdvHistoryPage: true,
  hdvSalesQuery: true,
  hdvMarketQuery: true,
  requestGuildInfo: true,
  teleportGuildFarm: true,
  teleportGuildHouse: true,
  removeCollector: true,
  placeCollector: true,
  defendCollector: true,
  openGuildTab: true,
  houseGuild: true,
  removeParkObject: true,
  guildBoost: true,
  guildBoostSpell: true,
  inviteToGuild: true,
  acceptGuildInvite: true,
  refuseGuildInvite: true,
  kickFromGuild: true,
  setMemberProfile: true,
  editGuildNote: true,
  editGuildAnnounce: true,
  createGuild: true,
  closeGuildCreate: true,
  submitCode: true,
  closeCode: true,
  buyHouse: true,
  sellHouse: true,
  closeHouseDialog: true,
  leaveHouse: true,
  addFriend: true,
  addFriendByAccount: true,
  addEnemyByAccount: true,
  removeFriend: true,
  addEnemy: true,
  removeEnemy: true,
  refreshFriends: true,
  refreshEnemies: true,
  setFriendNotify: true,
  login: true,
  submitNickname: true,
  selectServer: true,
  selectCharacter: true,
  createCharacter: true,
  deleteCharacter: true,
  requestRandomName: true,
  adminCommand: true,
  requestMap: true,
  requestServerTime: true,
  useEmote: true,
  useSmiley: true,
  tutorialStart: true,
  setDirection: true,
  freeSoul: true,
  answerMarriage: true,
  resetCharacter: true,
  whoIs: true,
  cinematicEnd: true,
  gameBeginOk: true,
  playerState: true,
  gmMove: true,
  tutorialTick: true,
  tutorialClick: true,
  tutorialCancel: true,
  switchCharacter: true,
  closeDocument: true,
  acceptDocumentQuest: true,
  ignorePlayer: true,
  spouse: true,
  obvi: true,
  attributeGift: true,
  disconnect: true,
  moveTo: true,
  useObject: true,
  attackGroup: true,
  showTriggers: true,
  boostStat: true,
  upgradeSpell: true,
  downgradeSpell: true,
  forgetSpell: true,
  resetStats: true,
  moveSpellShortcut: true,
  removeSpellShortcut: true,
  setItemShortcut: true,
  moveItemShortcut: true,
  removeItemShortcut: true,
  partyInvite: true,
  acceptParty: true,
  refuseParty: true,
  leaveParty: true,
  kickFromParty: true,
  followMember: true,
  allFollow: true,
  locateParty: true,
  setJobOptions: true,
  findCrafters: true,
  setPublicMode: true,
  requestCraft: true,
  payItem: true,
  payKamas: true,
  bankCraftRead: true,
  bankCraftMake: true,
  decraft: true,
  say: true,
  runCommand: true,
  dualClassQuery: true,
  dualClassChoose: true,
  dualClassRemove: true,
  edgeQuery: true,
  edgeGo: true,
  autopilotTo: true,
  autopilotCancel: true,
  prestigeOpen: true,
  prestigeRefresh: true,
  // Sprint 29 T2
  questsOpen: true,
  questsClose: true,
  questDetail: true,
  questsRefresh: true,
  searchSpot: true,
  pointsShopOpen: true,
  pointsShopBuy: true,
  leagueInfo: true,
  leagueJoin: true,
  leagueLeave: true,
  leagueConfigure: true,
  leagueRanking: true,
  leagueProfile: true,
  gladiaAction: true,
  gladiaView: true,
  gladiaExit: true,
  achievementsOpen: true,
  achievementsList: true,
  achievementDetail: true,
  achievementRewards: true,
  achievementClaim: true,
  achievementClaimAll: true,
  achievementPinnedRefresh: true,
  setChannel: true,
  toggleChannel: true,
  whisper: true,
  readChatTab: true,
  closePrivateChat: true,
  fightPlace: true,
  fightSwap: true,
  fightMoveControlled: true,
  fightReady: true,
  fightMove: true,
  castSpell: true,
  weaponAttack: true,
  passTurn: true,
  leaveFight: true,
  kickFromFight: true,
  fightOption: true,
  fightShowCell: true,
  fightChallengeTarget: true,
  attackCollector: true,
  listFights: true,
  fightDetails: true,
  joinFight: true,
  challengePlayer: true,
  acceptChallenge: true,
  refuseChallenge: true,
  heroesEnable: true,
  heroTeamRead: true,
  heroTeamQuery: true,
  heroTeamQuests: true,
  heroTeamAction: true,
  heroQuestReplay: true,
  teamCommand: true,
  requestTrade: true,
  npcTrade: true,
  collectorLoot: true,
  openMountInventory: true,
  openMerchant: true,
  buyFromMerchant: true,
  openOwnStore: true,
  sellInStore: true,
  removeFromStore: true,
  merchantMode: true,
  acceptTrade: true,
  offerItem: true,
  toggleReady: true,
  leaveExchange: true,
  openNpcShop: true,
  buy: true,
  sell: true,
  withdrawOffer: true,
  offerKamas: true,
  storeItem: true,
  takeItem: true,
  storeKamas: true,
  talkTo: true,
  answer: true,
  leaveDialog: true,
  equipItem: true,
  unequipItem: true,
  moveItem: true,
  destroyItem: true,
  dropItem: true,
  useItem: true,
  // Sprint 29 (T7)
  toggleCompanion: true,
};

export const AVAILABLE_INTENTS: ReadonlySet<string> = new Set(
  Object.keys(INTENT_REGISTRY),
);

export function handleIntent(
  state: SessionState,
  intent: Intent,
  now: number,
  lang: LangData = EMPTY_LANG,
): IntentOutcome {
  switch (intent.type) {
    case "login":
      return loginIntent(state, intent, now);
    case "submitNickname":
      return submitNicknameIntent(state, intent, now);
    case "selectServer":
      return selectServerIntent(state, intent, now);
    case "selectCharacter":
      return selectCharacterIntent(state, intent, now);
    case "createCharacter":
      return createCharacterIntent(state, intent, now);
    case "deleteCharacter":
      return deleteCharacterIntent(state, intent, now);
    case "requestRandomName":
      return requestRandomNameIntent(state, intent, now);
    case "adminCommand":
      return adminCommandIntent(state, intent, now);
    case "requestMap":
      return requestMapIntent(state, intent, now);
    case "requestServerTime":
      return requestServerTimeIntent(state, intent, now);
    case "useEmote":
      return useEmoteIntent(state, intent);
    case "useSmiley":
      return useSmileyIntent(state, intent);
    case "setDirection":
      return setDirectionIntent(state, intent);
    case "freeSoul":
      return freeSoulIntent(state, intent);
    case "answerMarriage":
      return answerMarriageIntent(state, intent);
    case "resetCharacter":
      return resetCharacterIntent(state, intent);
    case "whoIs":
      return whoIsIntent(state, intent);
    case "cinematicEnd":
      return cinematicEndIntent(state, intent);
    case "gameBeginOk":
      return gameBeginOkIntent(state, intent);
    case "playerState":
      return playerStateIntent(state, intent);
    case "gmMove":
      return gmMoveIntent(state, intent);
    case "tutorialStart":
      return tutorialStartIntent(state, intent, now);
    case "tutorialTick":
      return tutorialTickIntent(state, intent, now);
    case "tutorialClick":
      return tutorialClickIntent(state, intent, now);
    case "tutorialCancel":
      return tutorialCancelIntent(state, intent, now);
    case "switchCharacter":
      return switchCharacterIntent(state, intent);
    case "acceptDocumentQuest":
      return acceptDocumentQuestIntent(state, intent);
    case "closeDocument":
      return closeDocumentIntent(state, intent);
    case "ignorePlayer":
      return ignorePlayerIntent(state, intent);
    case "spouse":
      return spouseIntent(state, intent);
    case "obvi":
      return obviIntent(state, intent, now);
    case "attributeGift":
      return attributeGiftIntent(state, intent, now);
    case "disconnect":
      return disconnectIntent(state, intent, now);
    case "moveTo":
      return moveToIntent(state, intent, now);
    case "useObject":
      return useObjectIntent(state, intent, now);
    case "attackGroup":
      return attackGroupIntent(state, intent, now);
    case "showTriggers":
      return showTriggersIntent(state, intent, now);
    case "boostStat":
      return boostStatIntent(state, intent, now, lang);
    case "upgradeSpell":
      return upgradeSpellIntent(state, intent, now, lang);
    case "downgradeSpell":
      return downgradeSpellIntent(state, intent, now);
    case "forgetSpell":
      return forgetSpellIntent(state, intent, now);
    case "resetStats":
      return resetStatsIntent(state, intent, now);
    case "moveSpellShortcut":
      return moveSpellShortcutIntent(state, intent, now);
    case "removeSpellShortcut":
      return removeSpellShortcutIntent(state, intent, now);
    case "setItemShortcut":
      return setItemShortcutIntent(state, intent, now);
    case "moveItemShortcut":
      return moveItemShortcutIntent(state, intent, now);
    case "removeItemShortcut":
      return removeItemShortcutIntent(state, intent, now);
    case "setJobOptions":
      return setJobOptionsIntent(state, intent, now);
    case "findCrafters":
      return findCraftersIntent(state, intent, now);
    case "setPublicMode":
      return setPublicModeIntent(state, intent, now);
    case "requestCraft":
      return requestCraftIntent(state, intent, now);
    case "payItem":
      return payItemIntent(state, intent, now);
    case "payKamas":
      return payKamasIntent(state, intent, now);
    case "bankCraftRead":
      return bankCraftReadIntent(state, intent, now);
    case "bankCraftMake":
      return bankCraftMakeIntent(state, intent, now);
    case "decraft":
      return decraftIntent(state, intent, now);
    case "partyInvite":
      return partyInviteIntent(state, intent, now);
    case "acceptParty":
      return acceptPartyIntent(state, intent, now);
    case "refuseParty":
      return refusePartyIntent(state, intent, now);
    case "leaveParty":
      return leavePartyIntent(state, intent, now);
    case "kickFromParty":
      return kickFromPartyIntent(state, intent, now);
    case "followMember":
      return followMemberIntent(state, intent, now);
    case "allFollow":
      return allFollowIntent(state, intent, now);
    case "locateParty":
      return locatePartyIntent(state, intent, now);
    case "addIngredient":
      return addIngredientIntent(state, intent, now);
    case "removeIngredient":
      return removeIngredientIntent(state, intent, now);
    case "craft":
      return craftIntent(state, intent, now, lang);
    case "craftRepeat":
      return craftRepeatIntent(state, intent, now, lang);
    case "stopRepeat":
      return stopRepeatIntent(state, intent, now);
    case "replayLastCraft":
      return replayLastCraftIntent(state, intent, now);
    case "useZaap":
      return useZaapIntent(state, intent, now);
    case "useZaapi":
      return useZaapiIntent(state, intent, now);
    case "closeZaap":
      return closeZaapIntent(state, intent, now);
    case "fmRead":
      return fmReadIntent(state, intent, now);
    case "fmReadResend":
      return fmReadResendIntent(state, intent, now);
    case "fmSelectObject":
      return fmSelectObjectIntent(state, intent, now);
    case "fmSelectRune":
      return fmSelectRuneIntent(state, intent, now);
    case "fmSelectEffect":
      return fmSelectEffectIntent(state, intent, now);
    case "fmSelectSignature":
      return fmSelectSignatureIntent(state, intent, now, lang);
    case "fmAttempt":
      return fmAttemptIntent(state, intent, now);
    case "fmSeriesStart":
      return fmSeriesStartIntent(state, intent, now);
    case "fmSeriesStop":
      return fmSeriesStopIntent(state, intent, now);
    case "fmResend":
      return fmResendIntent(state, intent, now);
    case "fmTimeout":
      return fmTimeoutIntent(state, intent, now);
    case "fmToNative":
      return fmToNativeIntent(state, intent, now);
    case "fmToModern":
      return fmToModernIntent(state, intent, now);
    case "fmClose":
      return fmCloseIntent(state, intent, now);
    case "fmClearHistory":
      return fmClearHistoryIntent(state, intent, now);
    case "hdvOpenType":
      return hdvOpenTypeIntent(state, intent, now);
    case "hdvSelect":
      return hdvSelectIntent(state, intent, now, lang);
    case "hdvBuy":
      return hdvBuyIntent(state, intent, now);
    case "hdvSearch":
      return hdvSearchIntent(state, intent, now, lang);
    case "hdvSell":
      return hdvSellIntent(state, intent, now);
    case "hdvSwitchMode":
      return hdvSwitchModeIntent(state, intent, now);
    case "hdvWithdraw":
      return hdvWithdrawIntent(state, intent, now);
    case "hdvHistoryPage":
      return hdvHistoryPageIntent(state, intent, now);
    case "hdvSalesQuery":
      return hdvSalesQueryIntent(state, intent, now);
    case "hdvMarketQuery":
      return hdvMarketQueryIntent(state, intent, now);
    case "requestGuildInfo":
      return requestGuildInfoIntent(state, intent, now);
    case "teleportGuildFarm":
      return teleportGuildFarmIntent(state, intent, now);
    case "teleportGuildHouse":
      return teleportGuildHouseIntent(state, intent, now);
    case "placeCollector":
      return placeCollectorIntent(state, intent, now);
    case "removeCollector":
      return removeCollectorIntent(state, intent, now);
    case "defendCollector":
      return defendCollectorIntent(state, intent, now);
    case "openGuildTab":
      return openGuildTabIntent(state, intent, now);
    case "houseGuild":
      return houseGuildIntent(state, intent, now);
    case "removeParkObject":
      return removeParkObjectIntent(state, intent, now);
    case "guildBoost":
      return guildBoostIntent(state, intent, now);
    case "guildBoostSpell":
      return guildBoostSpellIntent(state, intent, now);
    case "inviteToGuild":
      return inviteToGuildIntent(state, intent, now);
    case "acceptGuildInvite":
      return acceptGuildInviteIntent(state, intent, now);
    case "refuseGuildInvite":
      return refuseGuildInviteIntent(state, intent, now);
    case "kickFromGuild":
      return kickFromGuildIntent(state, intent, now);
    case "setMemberProfile":
      return setMemberProfileIntent(state, intent, now);
    case "editGuildNote":
      return editGuildNoteIntent(state, intent, now);
    case "editGuildAnnounce":
      return editGuildAnnounceIntent(state, intent, now);
    case "createGuild":
      return createGuildIntent(state, intent, now);
    case "closeGuildCreate":
      return closeGuildCreateIntent(state, intent, now);
    case "toggleRide":
      return toggleRideIntent(state, intent, now);
    case "setMountXpShare":
      return setMountXpShareIntent(state, intent, now);
    case "renameMount":
      return renameMountIntent(state, intent, now);
    case "castrateMount":
      return castrateMountIntent(state, intent, now);
    case "freeMount":
      return freeMountIntent(state, intent, now);
    case "describeMount":
      return describeMountIntent(state, intent, now);
    case "moveStableMount":
      return moveStableMountIntent(state, intent, now);
    case "moveParkMount":
      return moveParkMountIntent(state, intent, now);
    case "buyPark":
      return buyParkIntent(state, intent, now);
    case "sellPark":
      return sellParkIntent(state, intent, now);
    case "closeParkDialog":
      return closeParkDialogIntent(state, intent, now);
    case "quickSetCreate":
      return quickSetCreateIntent(state, intent, now);
    case "quickSetRename":
      return quickSetRenameIntent(state, intent, now);
    case "quickSetSave":
      return quickSetSaveIntent(state, intent, now);
    case "quickSetEquip":
      return quickSetEquipIntent(state, intent, now);
    case "quickSetDelete":
      return quickSetDeleteIntent(state, intent, now);
    case "setQuickSetShortcut":
      return setQuickSetShortcutIntent(state, intent, now);
    case "submitCode":
      return submitCodeIntent(state, intent, now);
    case "closeCode":
      return closeCodeIntent(state, intent, now);
    case "buyHouse":
      return buyHouseIntent(state, intent, now);
    case "sellHouse":
      return sellHouseIntent(state, intent, now);
    case "closeHouseDialog":
      return closeHouseDialogIntent(state, intent, now);
    case "leaveHouse":
      return leaveHouseIntent(state, intent, now);
    case "addFriend":
      return addFriendIntent(state, intent, now);
    case "addEnemyByAccount":
      return addEnemyByAccountIntent(state, intent, now);
    case "addFriendByAccount":
      return addFriendByAccountIntent(state, intent, now);
    case "removeFriend":
      return removeFriendIntent(state, intent, now);
    case "addEnemy":
      return addEnemyIntent(state, intent, now);
    case "removeEnemy":
      return removeEnemyIntent(state, intent, now);
    case "refreshFriends":
      return refreshFriendsIntent(state, intent, now);
    case "refreshEnemies":
      return refreshEnemiesIntent(state, intent, now);
    case "setFriendNotify":
      return setFriendNotifyIntent(state, intent, now);
    case "runCommand":
      return runCommandIntent(state, intent, now);
    case "dualClassQuery":
      return dualClassQueryIntent(state, intent, now);
    case "dualClassChoose":
      return dualClassChooseIntent(state, intent, now);
    case "dualClassRemove":
      return dualClassRemoveIntent(state, intent, now);
    case "edgeQuery":
      return edgeQueryIntent(state, intent, now);
    case "edgeGo":
      return edgeGoIntent(state, intent, now);
    case "autopilotTo":
      return autopilotToIntent(state, intent, now, lang);
    case "autopilotCancel":
      return autopilotCancelIntent(state, intent, now);
    case "prestigeOpen":
      return prestigeOpenIntent(state, intent, now);
    case "prestigeRefresh":
      return prestigeRefreshIntent(state, intent, now);
    // Sprint 29 T2
    case "questsOpen":
      return questsOpenIntent(state, intent, now);
    case "questsClose":
      return questsCloseIntent(state, intent, now);
    case "questDetail":
      return questDetailIntent(state, intent, now);
    case "questsRefresh":
      return questsRefreshIntent(state, intent, now);
    case "searchSpot":
      return searchSpotIntent(state, intent, now);
    case "pointsShopOpen":
      return pointsShopOpenIntent(state, intent, now);
    case "pointsShopBuy":
      return pointsShopBuyIntent(state, intent, now);
    case "leagueInfo":
      return leagueInfoIntent(state, intent, now);
    case "leagueJoin":
      return leagueJoinIntent(state, intent, now);
    case "leagueLeave":
      return leagueLeaveIntent(state, intent, now);
    case "leagueConfigure":
      return leagueConfigureIntent(state, intent, now);
    case "leagueRanking":
      return leagueRankingIntent(state, intent, now);
    case "leagueProfile":
      return leagueProfileIntent(state, intent, now);
    case "gladiaAction":
      return gladiaActionIntent(state, intent, now);
    case "gladiaView":
      return gladiaViewIntent(state, intent, now);
    case "gladiaExit":
      return gladiaExitIntent(state, intent, now);
    case "achievementsOpen":
      return achievementsOpenIntent(state, intent, now);
    case "achievementsList":
      return achievementsListIntent(state, intent, now);
    case "achievementDetail":
      return achievementDetailIntent(state, intent, now);
    case "achievementRewards":
      return achievementRewardsIntent(state, intent, now);
    case "achievementClaim":
      return achievementClaimIntent(state, intent, now);
    case "achievementClaimAll":
      return achievementClaimAllIntent(state, intent, now);
    case "achievementPinnedRefresh":
      return achievementPinnedRefreshIntent(state, intent, now);
    case "say":
      return sayIntent(state, intent, now);
    case "setChannel":
    case "toggleChannel":
      return setChannelIntent(state, intent, now);
    case "whisper":
      return whisperIntent(state, intent, now);
    case "readChatTab":
      return readChatTabIntent(state, intent, now);
    case "closePrivateChat":
      return closePrivateChatIntent(state, intent, now);
    case "fightPlace":
      return fightPlaceIntent(state, intent, now);
    case "fightSwap":
      return fightSwapIntent(state, intent, now);
    case "fightMoveControlled":
      return fightMoveControlledIntent(state, intent, now);
    case "fightReady":
      return fightReadyIntent(state, intent, now);
    case "fightMove":
      return fightMoveIntent(state, intent, now);
    case "castSpell":
      return castSpellIntent(state, intent, now, lang);
    case "weaponAttack":
      return weaponAttackIntent(state, intent, now);
    case "passTurn":
      return passTurnIntent(state, intent, now);
    case "leaveFight":
      return leaveFightIntent(state, intent, now);
    case "kickFromFight":
      return kickFromFightIntent(state, intent, now);
    case "fightOption":
      return fightOptionIntent(state, intent, now);
    case "fightShowCell":
      return fightShowCellIntent(state, intent, now);
    case "fightChallengeTarget":
      return fightChallengeTargetIntent(state, intent, now);
    case "attackCollector":
      return attackCollectorIntent(state, intent, now);
    case "listFights":
      return listFightsIntent(state, intent, now);
    case "fightDetails":
      return fightDetailsIntent(state, intent, now);
    case "joinFight":
      return joinFightIntent(state, intent, now);
    case "challengePlayer":
      return challengePlayerIntent(state, intent, now);
    case "acceptChallenge":
      return acceptChallengeIntent(state, intent, now);
    case "refuseChallenge":
      return refuseChallengeIntent(state, intent, now);
    case "heroesEnable":
      return heroesEnableIntent(state, intent, now);
    case "heroTeamRead":
      return heroTeamReadIntent(state, intent, now);
    case "heroTeamQuery":
      return heroTeamQueryIntent(state, intent, now);
    case "heroTeamQuests":
      return heroTeamQuestsIntent(state, intent, now);
    case "heroTeamAction":
      return heroTeamActionIntent(state, intent, now);
    case "heroQuestReplay":
      return heroQuestReplayIntent(state, intent, now);
    case "teamCommand":
      return teamCommandIntent(state, intent, now);
    case "requestTrade":
      return requestTradeIntent(state, intent, now);
    case "npcTrade":
      return npcTradeIntent(state, intent, now);
    case "collectorLoot":
      return collectorLootIntent(state, intent, now);
    case "openMountInventory":
      return openMountInventoryIntent(state, intent, now);
    case "openMerchant":
      return openMerchantIntent(state, intent, now);
    case "buyFromMerchant":
      return buyFromMerchantIntent(state, intent, now);
    case "openOwnStore":
      return openOwnStoreIntent(state, intent, now);
    case "sellInStore":
      return sellInStoreIntent(state, intent, now);
    case "removeFromStore":
      return removeFromStoreIntent(state, intent, now);
    case "merchantMode":
      return merchantModeIntent(state, intent, now);
    case "acceptTrade":
      return acceptTradeIntent(state, intent, now);
    case "offerItem":
      return offerItemIntent(state, intent, now);
    case "toggleReady":
      return toggleReadyIntent(state, intent, now);
    case "leaveExchange":
      return leaveExchangeIntent(state, intent, now);
    case "openNpcShop":
      return openNpcShopIntent(state, intent, now);
    case "buy":
      return buyIntent(state, intent, now);
    case "sell":
      return sellIntent(state, intent, now);
    case "withdrawOffer":
      return withdrawOfferIntent(state, intent, now);
    case "offerKamas":
      return offerKamasIntent(state, intent, now);
    case "storeItem":
      return storeItemIntent(state, intent, now);
    case "takeItem":
      return takeItemIntent(state, intent, now);
    case "storeKamas":
      return storeKamasIntent(state, intent, now);
    case "talkTo":
      return talkToIntent(state, intent, now);
    case "answer":
      return answerIntent(state, intent, now);
    case "leaveDialog":
      return leaveDialogIntent(state, intent, now);
    case "equipItem":
      return equipItemIntent(state, intent, now, lang);
    case "unequipItem":
      return unequipItemIntent(state, intent, now, lang);
    case "moveItem":
      return moveItemIntent(state, intent, now, lang);
    case "destroyItem":
      return destroyItemIntent(state, intent, now);
    case "dropItem":
      return dropItemIntent(state, intent, now);
    case "useItem":
      return useItemIntent(state, intent, now);
    // Sprint 29 (T7)
    case "toggleCompanion":
      return toggleCompanionIntent(state, intent, now);
    default:
      // Intención desconocida (un llamador sin tipos): nada que hacer.
      return {
        result: { ok: false, reason: "invalid" },
        state,
        effects: [],
      };
  }
}
