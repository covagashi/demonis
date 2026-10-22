export const name = "@dc/game-core";

export { selectActorLabel } from "./actors/label";
export { createActorLang } from "./actors/lang";
export { selectActorFollowers, selectActorLook } from "./actors/look";
export { clearActorsOnNewMap, NO_ACTORS } from "./actors/reducer";
export {
  type ActorAnim,
  type ActorKind,
  type ActorLabel,
  type ActorLang,
  type ActorLook,
  type ActorMovement,
  type FollowerLook,
  LABEL_COLOR_CHARACTER,
  LABEL_COLOR_OTHER,
  LABEL_TITLE_COLOR,
  type LookColor,
  type LookColors,
  type MountLook,
  NPC_ALIGNMENT_COLORS,
  type ResolvedAccessory,
} from "./actors/types";
export { type ChatInputResult, parseChatInput } from "./chat/commands";
export { resolveInfo, splitMessage } from "./chat/inline";
export { linePrefix, selectChatLines } from "./chat/model";
export { MAX_CHAT_LINES } from "./chat/reducer";
export { sanitizeServerHtml } from "./chat/serverHtml";
export type {
  ChatItemRef,
  ChatLine,
  ChatLineKind,
  ChatPart,
} from "./chat/types";
export {
  type Clock,
  createFakeClock,
  type FakeClock,
  systemClock,
  type TimerHandle,
} from "./clock";
export {
  CLASS_IDS,
  characterLook,
  classGfx,
  classOfGfx,
  creationLook,
} from "./data/classLook";
export {
  MODERN_CLASSES,
  type ModernClass,
  modernClassById,
} from "./data/modernClasses";
export {
  DEFAULT_FIGHT_SETTINGS,
  type FightSettings,
  readFightSettings,
  type SelfCastKey,
} from "./fight/settings";
export {
  type AcceptChallengeIntent,
  type AdminCommandIntent,
  type AttackGroupIntent,
  AVAILABLE_INTENTS,
  type CastSpellIntent,
  type ChallengePlayerIntent,
  type CreateCharacterIntent,
  type DeleteCharacterIntent,
  type DisconnectIntent,
  type FightIntent,
  type FightMoveControlledIntent,
  type FightMoveIntent,
  type FightPlaceIntent,
  type FightReadyIntent,
  type FightSwapIntent,
  handleIntent,
  type Intent,
  type IntentFailure,
  type IntentOutcome,
  type IntentResult,
  type KickFromFightIntent,
  type LeaveFightIntent,
  type LoginIntent,
  type MoveItemShortcutIntent,
  type MoveSpellShortcutIntent,
  type MoveToIntent,
  type PartyInviteIntent,
  type PassTurnIntent,
  type RefuseChallengeIntent,
  type RemoveItemShortcutIntent,
  type RemoveSpellShortcutIntent,
  type RequestMapIntent,
  type RequestRandomNameIntent,
  type SayIntent,
  type SelectCharacterIntent,
  type SelectServerIntent,
  type SetChannelIntent,
  type SetItemShortcutIntent,
  type ShowTriggersIntent,
  type SubmitNicknameIntent,
  type UseObjectIntent,
  type WeaponAttackIntent,
} from "./intents/index";
export {
  type ObjectMenu,
  type ObjectMenuEntry,
  selectCurrentJobSkills,
  selectObjectMenu,
  selectTriggerCells,
} from "./interactive/objectMenu";
export {
  type SkillFlags,
  type SkillStateCode,
  skillState,
} from "./interactive/skillState";
export { EMPTY_LANG, type LangData } from "./lang/types";
export { type BuildMapResult, buildMapState } from "./map/mapState";
export { type LocalEvent, reduceLocal } from "./movement/local";
export { MOVE_TRANSMIT_TIMEOUT_MS } from "./movement/reducer";
export {
  createMoveScheduler,
  type MoveScheduler,
  type MoveSchedulerOptions,
} from "./movement/scheduler";
export { selectOwnLogicalCell } from "./movement/selectors";
export { reduce } from "./reduce";
export {
  type CharacterNameFailure,
  type CharacterNameResult,
  validateCharacterName,
} from "./rules/characterName";
export { regeneratedHp } from "./rules/regen";
export {
  type ActorMenuContext,
  buildActorMenu,
  type MenuItem,
  type MenuUiAction,
} from "./selectors/actorMenu";
export {
  selectEnemyCells,
  selectFight,
  selectFightPath,
  selectIsMyTurn,
  selectOccupiedCells,
  selectPlayedFighter,
  selectPlayedId,
  selectPlayedTeam,
  selectReachable,
  selectSpellCast,
  selectSpellCooldown,
} from "./selectors/fight";
export { fightFxCommands } from "./selectors/fightFx";
export { type FightLogLine, fightLogLines } from "./selectors/fightLog";
export {
  type FightResultBar,
  type FightResultDrop,
  type FightResultRow,
  type FightResultView,
  selectFightResultView,
} from "./selectors/fightResult";
export {
  type MovePreview,
  type PlacementView,
  type SpellAvailability,
  type SpellBarEntry,
  type SpellPreview,
  selectMovePreview,
  selectPlacementView,
  selectSpellBar,
  selectSpellPreview,
  selectTimeline,
  selectTurnDurationMs,
  selectTurnRemainingMs,
  type TimelineRow,
} from "./selectors/fightView";
export {
  type BannerSheet,
  ITEM_SHORTCUT_MAX,
  type MapInfo,
  MINIMAP_COLUMNS,
  MINIMAP_ROWS,
  type MinimapCell,
  type MinimapMarker,
  type MinimapMarkerKind,
  QUICK_BAR_PAGE_SIZE,
  type QuickBarContent,
  type QuickBarSlot,
  type QuickBarTab,
  SPELL_SHORTCUT_MAX,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMapInfo,
  selectMinimap,
  selectQuickBar,
  selectXpProgress,
} from "./selectors/hud";
export {
  type CharacterListItem,
  type LoginErrorView,
  type ServerListItem,
  type ServerStatus,
  selectCharacterList,
  selectLoginError,
  selectServerList,
} from "./selectors/preGame";
export {
  diffWorld,
  selectWorldActors,
  selectWorldModel,
} from "./selectors/world";
export {
  selectWorldFight,
  type WorldModelOptions,
} from "./selectors/worldFight";
export { autoReplies, type Effect } from "./session/autoReplies";
export {
  type CreateSessionOptions,
  createSession,
  type Session,
} from "./session/createSession";
export { reduceLink } from "./session/link";
export {
  type DuelState,
  FIGHT_CAST_CLOSE_MS,
  FIGHT_DIE_ANIM_MS,
  FIGHT_EVENTS_MAX,
  FIGHT_READY_CAST_GUARD_MS,
  type FightAction,
  type FightBuffEffect,
  type FightChallenge,
  type FightControlledInfo,
  type FightDrop,
  type FightEvent,
  type FighterKind,
  type FighterState,
  type FightMarker,
  type FightPhase,
  type FightResult,
  type FightResultLine,
  type FightState,
  type FightSummons,
  type FightTeam,
  type FightTurn,
  type FightZone,
  type PendingFightState,
  type SpellCastState,
} from "./state/fight";
export {
  createAccountState,
  createFightState,
  createInitialState,
} from "./state/initial";
export { selectCanMoveAllDirections, selectMapGrid } from "./state/selectors";
export type {
  AccountState,
  Actor,
  CharacterState,
  CharacterSummary,
  ChatState,
  DemonisState,
  DialogState,
  ExchangeState,
  InventoryState,
  ItemInstance,
  Language,
  LinkEvent,
  LinkState,
  LoginErrorInfo,
  MapGridData,
  MapHeader,
  MapState,
  OwnMoveState,
  PartyState,
  PendingAck,
  PendingState,
  Phase,
  RegenState,
  ServerEntry,
  SessionState,
  SpellEntry,
  SpellsState,
  StatsState,
} from "./state/types";
export {
  CONNECT_SPACING_MS,
  CONNECT_TIMEOUT_MS,
  type Endpoint,
  endpointKey,
  isTransportOpenErrorCode,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkClosedDetail,
  type LinkStatus,
  MAX_LINE_LENGTH,
  MAX_SESSIONS,
  SESSION_ID_RE,
  type SessionId,
  TRANSPORT_OPEN_ERROR_CODES,
  type Transport,
  TransportOpenError,
  type TransportOpenErrorCode,
} from "./transport";
export {
  type ConnectQueue,
  type ConnectQueueRegistry,
  createConnectQueue,
  createConnectQueueRegistry,
  sharedConnectQueues,
} from "./transport/connectQueue";
export {
  createReplayTransport,
  type ReplayOptions,
  type ReplayTransport,
} from "./transport/replay";
export type {
  CreatureResolver,
  CreatureSource,
  CreatureSprite,
  FxCommand,
  WorldActorAnim,
  WorldActorModel,
  WorldDiff,
  WorldFightModel,
  WorldFxBatch,
  WorldMapModel,
  WorldModel,
} from "./world/types";
