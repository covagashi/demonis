import type { SessionId } from "../transport";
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
    demonis: {},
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
