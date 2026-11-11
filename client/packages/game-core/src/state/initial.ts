import type { SessionId } from "../transport";
import { createAchievementsState } from "./achievements";
import { createDonationsState } from "./donations";
import type { FightState } from "./fight";
import { createGladiatroolState } from "./gladiatrool";
import { createGladiatroolOpenState } from "./gladiatroolOpen";
import { createDemonisHdvState } from "./hdv";
import { createLeagueState } from "./league";
import { IDLE_AUTOPILOT, NO_ARCHIMONSTERS } from "./navigation";
import { createQuestsState } from "./quests";
import type {
  AccountState,
  Language,
  SessionState,
  SocialState,
  StatsState,
} from "./types";
import { createWorldSystemsState } from "./world";
import { createWorldEntryState } from "./worldEntry";

/** Amigos, enemigos y gremio vacíos (sprint 23 T3); `loaded` falso hasta el primer `FL`/`iL`. */
export function createSocialState(): SocialState {
  return {
    ignored: [],
    friends: new Map(),
    enemies: new Map(),
    notifyOnConnect: false,
    spouse: null,
    guild: null,
    guildInvite: null,
    guildCreate: { open: false, error: null },
    guildResult: null,
    guildTab: null,
    loaded: { friends: false, enemies: false },
    pendingRemoval: { friend: null, enemy: null },
    lastError: null,
  };
}

/** Campos de la ficha (`As`, sprint 21) de unas estadísticas todavía vacías. */
export const EMPTY_STATS_SHEET: Pick<
  StatsState,
  | "capital"
  | "spellPoints"
  | "alignment"
  | "initiative"
  | "prospecting"
  | "effects"
> = Object.freeze({
  capital: 0,
  spellPoints: 0,
  alignment: Object.freeze({
    id: 0,
    displayedId: 0,
    level: 0,
    grade: 0,
    honor: 0,
    dishonor: 0,
    wings: false,
  }),
  initiative: 0,
  prospecting: 0,
  effects: Object.freeze({}),
});

/** Estado de una sesión recién creada (fase `idle`, sin cuenta ni enlace). */
export function createInitialState(sessionId: SessionId): SessionState {
  return {
    sessionId,
    phase: "idle",
    account: null,
    character: null,
    map: null,
    link: { role: null, status: "idle", detail: null },
    actors: new Map(),
    fight: null,
    lastFightResult: null,
    lastFightEnergyLost: null,
    lastFightChallenges: [],
    duel: null,
    stats: null,
    inventory: {
      items: new Map(),
      shortcuts: new Map(),
      kamas: 0,
      pods: { used: 0, max: 0 },
      setBonuses: new Map(),
      tool: null,
      lastError: null,
      quickSets: new Map(),
      quickSetError: null,
      quickSetPending: new Map(),
    },
    spells: {
      byId: new Map(),
      shortcuts: new Map(),
      boosts: new Map(),
      upgradeErrors: 0,
      forgetOpen: false,
    },
    jobs: { list: [] },
    party: null,
    social: createSocialState(),
    chat: {
      lines: [],
      channels: "",
      lastSendAt: {},
      privates: new Map(),
      unread: new Map(),
    },
    exchange: null,
    dialog: null,
    demonis: {
      heroTeam: { replies: new Map(), questTickets: [] },
      hdv: createDemonisHdvState(),
      fm: null,
      achievements: createAchievementsState(),
      dualClass: null,
      prestige: null,
      donations: createDonationsState(),
      league: createLeagueState(),
      gladiatrool: createGladiatroolState(),
      gladiatroolOpen: createGladiatroolOpenState(),
      edges: null,
      archimonsters: NO_ARCHIMONSTERS,
      autopilot: IDLE_AUTOPILOT,
    },
    world: createWorldSystemsState(),
    quests: createQuestsState(),
    worldEntry: createWorldEntryState(),
    pending: {
      move: {
        status: "idle",
        gaId: null,
        transmittedAt: null,
        lastRequestAt: null,
        lastResult: null,
      },
      acks: [],
      awaitingBn: 0,
      fight: {
        passQueued: false,
        castOpenSince: null,
        gameCreateDue: false,
        lastReadyAt: null,
        fightCount: 0,
      },
    },
  };
}

/** `AccountState` vacío que deja la intención `login` (con la autoselección pedida). */
export function createAccountState(
  name: string,
  language: Language,
  autoSelect: { serverId: number | null; characterId: number | null } = {
    serverId: null,
    characterId: null,
  },
): AccountState {
  return {
    name,
    language,
    nickname: null,
    community: null,
    isGm: false,
    secretQuestion: null,
    queuePosition: null,
    needsNickname: false,
    servers: [],
    serverCharacters: [],
    subscriptionMs: null,
    selectedServerId: null,
    gameEndpoint: null,
    ticket: null,
    switchTicket: null,
    gifts: null,
    characters: null,
    autoSelect: { ...autoSelect },
    lastError: null,
    serverError: null,
    lastCreateError: null,
    randomName: null,
    lastDeleteError: false,
    lastSelectError: false,
  };
}

/**
 * `FightState` vacío con la clave `fightKey`: colocación, sin luchadores, turno ni resultado (sprint
 * 17). `fight.join` (T5) parte de aquí y fija `phase`, `type`, `duel`, `spectator`, `canCancel` y
 * `placementEndsAt`.
 */
export function createFightState(fightKey: string): FightState {
  return {
    fightKey,
    phase: "placement",
    type: 0,
    duel: false,
    spectator: false,
    canCancel: false,
    placementEndsAt: null,
    myTeam: null,
    placementCells: [[], []],
    fighters: new Map(),
    turnOrder: [],
    turn: null,
    turnSerial: 0,
    controlledId: null,
    controlledInfo: null,
    summons: null,
    effects: [],
    challenges: [],
    zones: new Map(),
    cellOverrides: new Map(),
    spellCasts: new Map(),
    events: [],
    eventSeq: 0,
    result: null,
    energyLost: null,
    resultChallenges: [],
    options: { lock: false, partyOnly: false, help: false, spectators: true },
  };
}
