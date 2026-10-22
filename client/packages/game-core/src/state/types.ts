/**
 * Estado de la sesión (C4 más las ampliaciones del sprint 04). Todo son datos planos: sin
 * clases ni funciones, y los reducers nunca mutan. `Map` solo en los campos que C4 declara como
 * `ReadonlyMap`.
 */

import type { ItemShortcut, ItemWire, PacketOf } from "@dc/protocol";

import type { Actor } from "../actors/types";
import type { ChatLine } from "../chat/types";
import type { CellData } from "../rules/mapdata";
import type { LinkStatus, SessionId } from "../transport";
import type {
  DuelState,
  FightResult,
  FightState,
  PendingFightState,
} from "./fight";

export type Phase =
  | "idle"
  | "login"
  | "queue"
  | "serverPick"
  | "charPick"
  | "entering"
  | "world"
  | "closed";

export type Language = "es" | "fr" | "en";

/** Una entrada de `AH` (`login.servers`). */
export interface ServerEntry {
  id: number;
  state: number;
  completion: number;
  canLog: boolean;
}

/** Una entrada de `ALK` (`char.list`). */
export type CharacterSummary = PacketOf<"char.list">["characters"][number];

export interface LoginErrorInfo {
  code: string;
  version?: string;
  ban?: { days: number; hours: number; minutes: number };
}

export interface AccountState {
  /** Cuenta tal como se escribió. */
  name: string;
  language: Language;
  /** `Ad`. */
  nickname: string | null;
  /** `Ac`. */
  community: number | null;
  /** `AlK`. */
  isGm: boolean;
  /** `AQ`. */
  secretQuestion: string | null;
  /** `Af` del login. */
  queuePosition: number | null;
  /** `AlEr` / `AlEs`. */
  needsNickname: boolean;
  /** `AH`. */
  servers: readonly ServerEntry[];
  /** `AxK`. */
  serverCharacters: readonly { id: number; characters: number }[];
  subscriptionMs: number | null;
  selectedServerId: number | null;
  /** `AYK`. */
  gameEndpoint: { host: string; port: number } | null;
  /** `AYK` (id de cuenta; no es secreto). */
  ticket: string | null;
  /** `ALK`; `null` = aún no llegó. */
  characters: readonly CharacterSummary[] | null;
  autoSelect: { serverId: number | null; characterId: number | null };
  lastError: LoginErrorInfo | null;
  serverError: { code: string; servers: readonly number[] } | null;
  lastCreateError: string | null;
  /** `APK`: último nombre aleatorio recibido; lo vacía la intención `requestRandomName`. */
  randomName: string | null;
  lastDeleteError: boolean;
  lastSelectError: boolean;
}

export interface CharacterState {
  id: number;
  name: string;
  level: number;
  classId: number;
  sex: number;
  gfx: number;
  colors: readonly [number, number, number];
  /** Campo 10 de `ASK` sin interpretar (el sprint 21 crea `InventoryState`). */
  itemsWire: readonly ItemWire[];
  /**
   * Restricciones (`AR`, base 36); 0x2000 = puede moverse en las 8 direcciones. 0 hasta que llega
   * el primer `AR` tras `ASK` (sprint 11).
   */
  restrictions: number;
}

/**
 * Cabecera del mapa, la que deja el `GDM` corto (sprint 04). `error` solo existe si el
 * `GDM` completo no se pudo decodificar (sprint 11).
 */
export interface MapHeader {
  id: number;
  date: string;
  keyHex: string;
  loaded: boolean;
  /**
   * Frame de `GDF` por celda (1-based, crudo). Sin entrada = frame 1. Lo vacía todo `GDM`
   * corto y lo conserva el completo (sprint 12 T2; `packages/world/README.md` §4).
   */
  objectFrames: ReadonlyMap<number, number>;
  /**
   * Interactividad de `GDF` por celda. Sin entrada = el bit `layerObject2Interactive` de la
   * celda. Un `GDF` sin tercer campo no la cambia.
   */
  objectInteractive: ReadonlyMap<number, boolean>;
  error?: string;
}

/** Rejilla del mapa, la que aporta el `GDM` completo pedido con `GD` (sprint 11). */
export interface MapGridData {
  width: number;
  height: number;
  /** Número de celdas reales: `cells.length`. */
  cellCount: number;
  /** `cells.length != cellCountFor(width, height)` (p. ej. mapa 7787: 180 en vez de 173). */
  irregular: boolean;
  backgroundId: number;
  musicId: number;
  ambianceId: number;
  outdoor: boolean;
  capabilities: number;
  cells: ReadonlyArray<CellData>;
}

/**
 * Mapa actual: solo la cabecera entre el `GDM` corto y el completo, y cabecera más rejilla
 * después. Se estrecha con `selectMapGrid` (`map/mapState.ts`).
 */
export type MapState = MapHeader | (MapHeader & MapGridData);

export interface LinkState {
  role: "login" | "game" | null;
  status: LinkStatus | "idle";
  detail: string | null;
}

/** Evento del transporte ya atribuido a un enlace (lo construye el runtime). */
export interface LinkEvent {
  role: "login" | "game";
  status: LinkStatus;
  detail?: string;
  /**
   * Cierre que no acaba la sesión: solo el del login tras `AYK` (traspaso al game), lo inicie
   * quien lo inicie. Lo calcula el runtime.
   */
  expected: boolean;
}

// Tipos provisionales de campos que todavía no rellena nadie.
/**
 * Regeneración de vida: +1 PV cada `msPerHp` ms desde `since` (reloj de la sesión). `ILS` la
 * arranca y `ILF0` la para; fuera de pelea el servidor manda 2000 al salir de pelea, 500 de pie y
 * 250 sentado.
 */
export interface RegenState {
  readonly msPerHp: number;
  readonly since: number;
}
/**
 * Estadísticas del personaje (`As`, sprint 16 T3; el sprint 21 añade el resto de bloques).
 * `hp.current` es la base del último `As` (o la ya regenerada al cambiar el ritmo); la vida que se
 * ve la da `selectDisplayedHp`.
 */
export interface StatsState {
  readonly xp: {
    readonly current: number;
    readonly min: number;
    readonly max: number;
  };
  readonly hp: { readonly current: number; readonly max: number };
  readonly energy: { readonly current: number; readonly max: number };
  /** Total (quinto valor) del bloque de efecto 111. */
  readonly ap: number;
  /** Total (quinto valor) del bloque de efecto 128. */
  readonly mp: number;
  /** Total (quinto valor) del bloque de efecto 117 (alcance, PO); 0 si no viene (sprint 17). */
  readonly range: number;
  readonly regen: RegenState | null;
}
/** Objeto del inventario; provisional = `ItemWire` (lo detalla el sprint 21). */
export type ItemInstance = ItemWire;
/** Inventario; forma del sprint 21. */
export interface InventoryState {
  items: ReadonlyMap<number, ItemInstance>;
  /** Barra de objetos (`OrA`/`OrR`): posición 1 a 30. */
  shortcuts: ReadonlyMap<number, ItemShortcut>;
  kamas: number;
  pods: { used: number; max: number };
  setBonuses: ReadonlyMap<number, unknown>;
  tool: ItemInstance | null;
  lastError: string | null;
}
/** Hechizo de `SL`. */
export interface SpellEntry {
  readonly id: number;
  readonly level: number;
}
/** Hechizos; el sprint 21 amplía `byId`. */
export interface SpellsState {
  byId: ReadonlyMap<number, SpellEntry>;
  /** Barra de hechizos (`SL`/`SM`/`SR`): posición 1 a 31 -> id de hechizo. */
  shortcuts: ReadonlyMap<number, number>;
}
/** Grupo; lo detalla el sprint 20. */
export type PartyState = Readonly<Record<string, unknown>>;
/** Chat; forma del sprint 16. */
export interface ChatState {
  /** Máximo 500; las más antiguas se descartan (`chat/reducer.ts`). */
  lines: readonly ChatLine[];
  /** Letras de canal activas (`cC`). */
  channels: string;
  /** Último envío por canal, en ms del reloj de la sesión (antiflood local de `*`). */
  lastSendAt: Readonly<Record<string, number>>;
  /** Brújula del servidor (`IC<x>|<y>`); ausente tras `IC|`. Alimenta la bandera del minimapa. */
  compass?: { x: number; y: number };
}
/** Intercambio; lo detalla el sprint 20. */
export type ExchangeState = Readonly<Record<string, unknown>>;
/** Diálogo con PNJ; lo detalla el sprint 20. */
export type DialogState = Readonly<Record<string, unknown>>;
/** Funciones propias de Demonis (`YH*`, `ZHA`...); lo detalla el sprint 19. */
export type DemonisState = Readonly<Record<string, unknown>>;
/**
 * Movimiento propio visto desde la sesión (sprint 14, C4). `transmitting` = `GA001` enviado y sin
 * difusión todavía; `moving` = difusión recibida (también la del Autopilot) y sin `GKK`/`GKE`.
 */
export interface OwnMoveState {
  status: "idle" | "transmitting" | "moving";
  gaId: number | null;
  transmittedAt: number | null;
  lastRequestAt: number | null;
  lastResult: "ok" | "rejected" | "refused" | "timeout" | null;
}
/**
 * `GKK` que la sesión debe enviar al vencer `dueAt` (reloj de la sesión). `fightMove` (sprint 17)
 * es el movimiento propio en pelea: su `GKK` no recibe `BN` (`game/GameClient.java:7395-7446`), así
 * que `ack.sent` no suma `awaitingBn`.
 */
export interface PendingAck {
  gaId: number;
  dueAt: number;
  kind: "move" | "action" | "fightMove";
}
/**
 * `GA` en curso y acuses pendientes (sprint 14). `awaitingBn` cuenta los `BN` que contestarán a
 * los `GKK`/`GKE` ya enviados: un `BN` sin acuse pendiente mientras se transmite es un rechazo.
 */
export interface PendingState {
  move: OwnMoveState;
  acks: readonly PendingAck[];
  awaitingBn: number;
  /** `now` de la última `showTriggers` aceptada (sprint 14 T4); ausente = nunca. */
  lastTriggersAt?: number | null;
  /** Envíos diferidos de pelea (sprint 17, `docs/fight.md`). */
  fight: PendingFightState;
}

export type { Actor, FightState };

export interface SessionState {
  sessionId: SessionId;
  phase: Phase;
  account: AccountState | null;
  character: CharacterState | null;
  map: MapState | null;
  link: LinkState;
  /** Actores del mapa por id (sprint 13; `actors/types.ts`). */
  actors: ReadonlyMap<number, Actor>;
  /** Pelea en curso (sprint 17, `state/fight.ts`); `null` fuera de pelea (invariante F1). */
  fight: FightState | null;
  /** Resultado de la última pelea, copiado de `fight.result` al llegar el `GDM` siguiente. */
  lastFightResult: FightResult | null;
  /** `FightState.energyLost` de la última pelea, copiado junto a `lastFightResult`. */
  lastFightEnergyLost: number | null;
  /** Reto a duelo pendiente en el que participa el personaje (`GA;900`). */
  duel: DuelState | null;
  stats: StatsState | null;
  inventory: InventoryState;
  spells: SpellsState;
  party: PartyState | null;
  chat: ChatState;
  exchange: ExchangeState | null;
  dialog: DialogState | null;
  demonis: DemonisState;
  pending: PendingState;
}
