/**
 * Ayudas de los tests del sprint 04: sesiones C9 sintéticas (mientras `fixtures/golden/` esté
 * vacío, sprint 01 PARCIAL) y atajos para llevar el estado de una fase a otra.
 */

import {
  DEFAULT_PARSE_CONTEXT,
  parseServer,
  type ServerPacket,
} from "@dc/protocol";

import { reduce } from "../src/reduce";
import type { FighterState, FightState } from "../src/state/fight";
import {
  createAccountState,
  createFightState,
  createInitialState,
} from "../src/state/initial";
import type { Language, SessionState } from "../src/state/types";

export const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";

/** Lo que el login manda tras las credenciales (con cuenta MJ y dos servidores). */
export const LOGIN_OK = [
  `HC${KEY}`,
  "Af0|0|0|1|-1",
  "AdDcuno",
  "Ac0",
  "AH1;0;110;1|2;1;110;1",
  "AlK1",
  "AQDOFUS?",
  "AxK86400000|2,1",
] as const;

/** Del `AYK` a la lista de personajes. */
export const TICKET_AND_LIST = [
  "AYK127.0.0.1:15555;17",
  "HG",
  "ATK0",
  "AV0",
  "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0",
] as const;

/** Del `ASK` al mapa cargado. */
export const SELECT_AND_ENTER = [
  "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|",
  "GCK|1|Dcuno",
  "GDM|10298|0802221745|3a045c1f",
  "GDK",
] as const;

export function packet(line: string, fighting = false): ServerPacket {
  return parseServer(line, fighting ? { fighting } : DEFAULT_PARSE_CONTEXT);
}

type Reducer = (s: SessionState, p: ServerPacket, now: number) => SessionState;

/** Pasa cada línea por `parseServer` y por `reduce`. */
export function feed(
  reduce: Reducer,
  state: SessionState,
  lines: readonly string[],
  now = 0,
): SessionState {
  let current = state;
  for (const line of lines) {
    const ex = current.exchange;
    const ctx =
      ex !== null && ex.phase === "open"
        ? { ...DEFAULT_PARSE_CONTEXT, exchangeType: ex.type }
        : DEFAULT_PARSE_CONTEXT;
    current = reduce(current, parseServer(line, ctx), now);
  }
  return current;
}

export interface LoginStateOptions {
  account?: string;
  language?: Language;
  serverId?: number;
  characterId?: number;
}

/** El estado que deja la intención `login` (tabla de la máquina de fases). */
export function loginState(opts: LoginStateOptions = {}): SessionState {
  return {
    ...createInitialState("h1"),
    phase: "login",
    account: createAccountState(
      opts.account ?? "dctest1",
      opts.language ?? "es",
      {
        serverId: opts.serverId ?? null,
        characterId: opts.characterId ?? null,
      },
    ),
    link: { role: "login", status: "connecting", detail: null },
  };
}

/** Congela en profundidad (salvo `Map`/`Set`) para detectar mutaciones. */
export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  Object.freeze(value);
  if (value instanceof Map || value instanceof Set) return value;
  for (const key of Object.keys(value)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

// Estados de cada fase, construidos con el reducer real a partir de las sesiones sintéticas.
export const serverPickState = (opts: LoginStateOptions = {}): SessionState =>
  feed(reduce, loginState(opts), LOGIN_OK);
export const charPickState = (opts: LoginStateOptions = {}): SessionState =>
  feed(reduce, serverPickState(opts), TICKET_AND_LIST);
export const worldState = (opts: LoginStateOptions = {}): SessionState =>
  feed(reduce, charPickState(opts), SELECT_AND_ENTER);

/**
 * `FightState` mínimo para los tests (sprint 17): colocación vacía, sin luchadores ni turno. Lo
 * que haga falta se pasa en `over`.
 */
export function makeFight(over: Partial<FightState> = {}): FightState {
  return { ...createFightState("test:0:1"), ...over };
}

/** `FighterState` de jugador vivo y visible, equipo 0, sin estados (sprint 17). */
export function makeFighter(
  id: number,
  over: Partial<FighterState> = {},
): FighterState {
  return {
    id,
    team: 0,
    cell: 0,
    dir: 1,
    hp: null,
    hpMax: null,
    ap: null,
    mp: null,
    dead: false,
    hidden: false,
    ready: false,
    states: new Set(),
    summonedBy: null,
    carriedBy: null,
    kind: "player",
    ...over,
  };
}
