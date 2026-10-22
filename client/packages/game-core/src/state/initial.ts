import type { SessionId } from "../transport";
import type { FightState } from "./fight";
import type { AccountState, Language, SessionState } from "./types";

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
    },
    spells: { byId: new Map(), shortcuts: new Map() },
    party: null,
    chat: { lines: [], channels: "", lastSendAt: {} },
    exchange: null,
    dialog: null,
    demonis: { heroTeam: { replies: new Map(), questTickets: [] } },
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
  };
}
