/**
 * Estado de la sesión (C4 más las ampliaciones del sprint 04). Todo son datos planos: sin
 * clases ni funciones, y los reducers nunca mutan. `Map` solo en los campos que C4 declara como
 * `ReadonlyMap`.
 */

import type {
  FriendEntryWire,
  GuildBoostsPacket,
  GuildCollectorAttackerWire,
  GuildCollectorDefenderWire,
  GuildCollectorWire,
  GuildFarmWire,
  GuildHouseWire,
  GuildMemberWire,
  ItemEffect,
  ItemInstance,
  ItemShortcut,
  ItemWire,
  MerchantEntry,
  PacketOf,
  ShopEntry,
  SpouseWire,
  StatBlock,
} from "@dc/protocol";

import type { Actor } from "../actors/types";
import type { ChatLine, ChatOverhead } from "../chat/types";
import type { CellData } from "../rules/mapdata";
import type { LinkStatus, SessionId } from "../transport";
import type { AchievementsState } from "./achievements";
import type { DonationsState } from "./donations";
import type { DualClassState } from "./dualClass";
import type {
  DuelState,
  FightChallenge,
  FightResult,
  FightState,
  PendingFightState,
} from "./fight";
import type { FmState } from "./fm";
import type { GladiatroolState } from "./gladiatrool";
import type { GladiatroolOpenState } from "./gladiatroolOpen";
import type { DemonisHdvState, HdvState } from "./hdv";
import type { HeroTeamState } from "./heroTeam";
import type { LeagueState } from "./league";
import type { AutopilotState, EdgesState } from "./navigation";
import type { PrestigeState } from "./prestige";
import type { QuestsState } from "./quests";
import type { QuickSet, QuickSetPending } from "./quickSets";
import type { SecureCraftState } from "./secureCraft";
import type { WorldSystemsState } from "./world";
import type { WorldEntryState } from "./worldEntry";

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
  /** Regalos de la cuenta (`Ag1`, sprint 47 H12); `null` sin regalos. */
  gifts: {
    title: string;
    text: string;
    items: readonly { templateId: number; quantity: number }[];
  } | null;
  /** `HS<ticket>` del game: se manda al login en lugar de la contraseña (cambio de personaje). */
  switchTicket: string | null;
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
  /** Capital de características por repartir (`AB`). */
  readonly capital: number;
  /** Puntos de hechizo por repartir (`SB`/`SD`). */
  readonly spellPoints: number;
  readonly alignment: {
    readonly id: number;
    readonly displayedId: number;
    readonly level: number;
    readonly grade: number;
    readonly honor: number;
    readonly dishonor: number;
    readonly wings: boolean;
  };
  readonly initiative: number;
  readonly prospecting: number;
  /** Los 42 bloques de `As` por id de efecto (111, 128, ...): `base, equipment, gifts, buff, total`. */
  readonly effects: Readonly<Record<number, StatBlock>>;
}
/**
 * Objeto del inventario con la firma del sprint 21 (T2), fijada por el sprint 20 (T1):
 * `packages/protocol/src/items/itemString.ts`. Lo carga `ASK` y lo actualizan `item.*` (T4).
 */
export type { ItemEffect, ItemInstance };
/** Inventario; forma del sprint 21. `items` por guid (sprint 20, T4). */
export interface InventoryState {
  items: ReadonlyMap<number, ItemInstance>;
  /** Barra de objetos (`OrA`/`OrR`): posición 1 a 30. */
  shortcuts: ReadonlyMap<number, ItemShortcut>;
  kamas: number;
  pods: { used: number; max: number };
  /** Panoplias activas (`OS+`/`OS-`): id de panoplia -> `<plantillas;>|<efectos>` sin interpretar. */
  setBonuses: ReadonlyMap<number, string>;
  /** Oficio de la herramienta equipada (`OT`), o `null`. */
  tool: number | null;
  /** Último error de objetos: `equip:<código>` (`OAE`) o `delete` (`OdE`); se borra con un `OM`. */
  lastError: string | null;
  /** Equipamientos rápidos por hueco 0 a 9 (`xC`, `Os`; sprint 28 T3, `state/quickSets.ts`). */
  quickSets: ReadonlyMap<number, QuickSet>;
  /** Último `cs` de rechazo de conjuntos (para la franja de error del Inventario), o `null`. */
  quickSetError: string | null;
  /** Acción de conjunto sin respuesta por hueco; la UI la da por caducada a los 3 s. */
  quickSetPending: ReadonlyMap<number, QuickSetPending>;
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
  /** Boosts de hechizo por equipo (`SB`): id de hechizo -> id de efecto -> valor. */
  boosts: ReadonlyMap<number, ReadonlyMap<number, number>>;
  /** `SUE` recibidos en la sesión: el panel Hechizos avisa cuando sube (el paquete no trae datos). */
  upgradeErrors: number;
  /** Ventana «Olvidar un hechizo» abierta por el servidor (`SF+`, Dopeul); se cierra con `SF-`, `SUK` o al cancelar. */
  forgetOpen: boolean;
}
/** Opciones de taller de un oficio (bits de `JO`: 1 barato, 2 gratis si falla, 4 sin recursos). */
export interface JobOptions {
  cheap: boolean;
  freeOnFail: boolean;
  noResource: boolean;
}
/** Habilidad de un oficio (`JS`); `craft` = receta, si no recolección. */
export interface JobSkillEntry {
  skillId: number;
  /** Recolección: cantidad mínima. Receta: casillas del taller. */
  min: number;
  max: number;
  /** Solo recolección, en milisegundos. */
  time?: number;
  /** Solo receta, en porcentaje. */
  chance?: number;
  craft: boolean;
}
/** Un oficio del personaje. */
export interface JobEntry {
  jobId: number;
  /** Posición en el primer `JS`; es el índice que usa `JO` en los dos sentidos. */
  clientIndex: number;
  level: number;
  xp: { min: number; cur: number; next: number };
  skills: readonly JobSkillEntry[];
  options: JobOptions;
  publicSlots: number;
}
/** Oficios; `list` conserva el orden de llegada (`clientIndex`). */
export interface JobsState {
  list: readonly JobEntry[];
}
/**
 * Miembro del grupo (`PM+`/`PM~`, `common/SocketManager.java:1708-1745`), con los nombres del
 * sprint 23 (T2). Colores en decimal (`-1` = sin color).
 */
export interface PartyMember {
  id: number;
  name: string;
  gfx: number;
  colors: readonly [number, number, number];
  /** Campo de accesorios tal cual (`,,,,`). */
  accessories: string;
  hp: { cur: number; max: number };
  level: number;
  initiative: number;
  prospection: number;
}
/** Invitación pendiente (`PIK<invitador>|<invitado>`). */
export interface PartyInvite {
  from: string;
  to: string;
}
/** Posición de un miembro del grupo (`IH`, respuesta a `PW`). */
export interface PartyLocation {
  x: number;
  y: number;
  mapId: number;
  id: number;
  name: string;
}
/**
 * Bandera del mapa del mundo puesta por el servidor con `IH` (`Basics.aks_infos_highlightCoords` del
 * Flash): fénix del fantasma (`phoenix`, `Player.java:6311`) o posición de un miembro del grupo
 * (`group`, con su nombre como etiqueta, `MapExplorer.multipleSelect`).
 */
export type MapHighlight =
  | { kind: "phoenix"; x: number; y: number }
  | { kind: "group"; x: number; y: number; label: string };
/**
 * Grupo (C4, sprint 20 T4, ampliado en el sprint 23 T2 sin renombrar nada). La brújula (`IC`) no
 * está aquí: sigue en `ChatState.compass`. Con solo una
 * invitación (`PIK` sin grupo) existe con `leaderId === null` y `members` vacío.
 */
export interface PartyState {
  leaderId: number | null;
  leaderName: string | null;
  members: ReadonlyMap<number, PartyMember>;
  invite: PartyInvite | null;
  /** Miembro al que sigo (`PF+<id>`); `null` tras `PF-` (sprint 23 T2). */
  following: number | null;
  /** Posiciones de la última respuesta `IH` a `PW` (sprint 23 T2). */
  locations: readonly PartyLocation[];
}
/** Amigo o enemigo (`FL`/`iL`/`FAK`/`iAK`); la clave del mapa es `account`. */
export type FriendEntry = FriendEntryWire;
/** Cónyuge de `FS`. */
export type SpouseState = SpouseWire;
/** Miembro de `gIM+` (11 campos); la clave del mapa `members` es `id`. */
export type GuildMember = GuildMemberWire;
/** Fecha (ms epoch, `0` = sin texto), autor y texto de la nota o del anuncio (`gIG`, `gII`). */
export interface GuildText {
  date: number;
  author: string;
  text: string;
}
/** Combate de un recaudador del gremio (`gITp+`, `gITP`). */
export interface GuildCollectorFight {
  attackers: readonly GuildCollectorAttackerWire[];
  defenders: readonly GuildCollectorDefenderWire[];
}
/**
 * Gremio propio (sprint 23 T5). Existe desde el `gS` (nombre, emblema y derechos) y es `null`
 * sin gremio. Las secciones que se piden aparte (`level`/`xp`/`note` con `gIG`, `announce` con
 * `gII`, `members` con `gIM`, `boosts`, `farms`, `houses` y `collectors`) valen `null` hasta que
 * llegan. La invitación pendiente vive fuera (`SocialState.guildInvite`) porque llega sin gremio.
 */
export interface GuildState {
  name: string;
  emblem: {
    bg: number;
    bgColor: number;
    symbol: number;
    symbolColor: number;
  };
  /** Derechos propios; `1` = líder, lo puede todo (`guild/rights.ts`). */
  myRights: number;
  level: number | null;
  /** `max` es `null` en el nivel máximo. */
  xp: { min: number; cur: number; max: number | null } | null;
  haveTenMembers: boolean;
  note: GuildText | null;
  announce: GuildText | null;
  members: ReadonlyMap<number, GuildMember> | null;
  boosts: Omit<GuildBoostsPacket, "kind"> | null;
  farms: { max: number; farms: readonly GuildFarmWire[] } | null;
  houses: readonly GuildHouseWire[] | null;
  collectors: {
    current: number;
    max: number;
    cost: number;
    list: readonly GuildCollectorWire[];
    /** Reloj de la sesión al llegar el `gITM`: la cuenta atrás de `timer` empieza ahí. */
    receivedAt: number;
  } | null;
  /** Combates de recaudadores por id de recaudador. */
  collectorFights: ReadonlyMap<number, GuildCollectorFight>;
}
/** Pestañas de la ventana del gremio. */
export type GuildTabName =
  | "members"
  | "collectors"
  | "farms"
  | "houses"
  | "boosts"
  | "rights";
/**
 * Petición de abrir la ventana del gremio en una pestaña (sprint 49): `gUT`/`gUF` del servidor o el
 * enlace del aviso de ataque en el chat. `seq` crece en cada petición.
 */
export interface GuildTabRequest {
  tab: GuildTabName;
  seq: number;
}
/** Invitación de gremio recibida (`gJr`); `fromId` es el que se manda en `gJK`/`gJE`. */
export interface GuildInvite {
  fromId: number;
  fromName: string;
  guildName: string;
}
/** Panel de creación de gremio (`gn`, `gC`, `gV`). */
export interface GuildCreateState {
  open: boolean;
  error: "hasGuild" | "nameTaken" | "emblemTaken" | null;
}
/** Último resultado de invitar o expulsar (`gJ*`, `gK*`) para la UI. */
export type GuildResult =
  | {
      op: "invite";
      result:
        | "sent"
        | "notFound"
        | "busy"
        | "hasGuild"
        | "noRight"
        | "refused"
        | "accepted";
      name: string | null;
    }
  | {
      op: "kick";
      result: "kicked" | "notMember" | "noRight";
      by: string | null;
      target: string | null;
    };
/** Último error de amigos o enemigos (`FAE`, `FDE`, `iAE`, `iDE`) para la UI (sprint 23 T3). */
export interface SocialError {
  op: "add" | "remove";
  side: "friend" | "enemy";
  code: string;
}
/**
 * Amigos, enemigos y gremio (sprint 23, T3). `friends` y `enemies` van por la clave `account`
 * (seudónimo de la cuenta). `loaded` pasa a `true` con el primer `FL`/`iL`; hasta entonces la UI
 * muestra «cargando». `pendingRemoval` guarda la clave que la última intención de borrado
 * pretende quitar, porque `FDK` e `iDK` no dicen cuál se borró.
 */
export interface SocialState {
  /**
   * Jugadores ignorados en esta sesión (sprint 47, H36; «Ignorar» de `AskYesNoIgnore`), en
   * minúsculas: sus peticiones se rechazan solas y su chat no se enseña.
   */
  ignored: readonly string[];
  friends: ReadonlyMap<string, FriendEntry>;
  enemies: ReadonlyMap<string, FriendEntry>;
  /** `FO+`/`FO-`: avisos de conexión de amigos. */
  notifyOnConnect: boolean;
  spouse: SpouseState | null;
  guild: GuildState | null;
  /** Invitación a un gremio pendiente de aceptar (sprint 23 T5). */
  guildInvite: GuildInvite | null;
  guildCreate: GuildCreateState;
  guildResult: GuildResult | null;
  /** Última petición de abrir el gremio en una pestaña (sprint 49). */
  guildTab: GuildTabRequest | null;
  loaded: { friends: boolean; enemies: boolean };
  pendingRemoval: { friend: string | null; enemy: string | null };
  lastError: SocialError | null;
}
/** Chat; forma del sprint 16. */
export interface ChatState {
  /** Máximo 1000 (sprint 23); las más antiguas se descartan (`chat/reducer.ts`). */
  lines: readonly ChatLine[];
  /** Letras de canal activas (`cC`). */
  channels: string;
  /**
   * Último envío por canal, en ms del reloj de la sesión (antiflood local, `chat/rules.ts`).
   * Es el `lastSent` del plan del sprint 23 (desviación de nombre).
   */
  lastSendAt: Readonly<Record<string, number>>;
  /**
   * Conversaciones privadas por nombre del otro jugador (sprint 23): las líneas `F` y `T`
   * (`ChatLine`, desviación: no hay `ChatMessage`), máximo 200 por conversación.
   */
  privates: ReadonlyMap<string, readonly ChatLine[]>;
  /** Mensajes sin leer por pestaña (`chat/tabs.ts`); `markChatTabRead` la pone a cero. */
  unread: ReadonlyMap<string, number>;
  /** Brújula del servidor (`IC<x>|<y>`); ausente tras `IC|`. Alimenta la bandera del minimapa. */
  compass?: { x: number; y: number };
  /**
   * Bocadillos y caritas recientes (sprint 51, `chat/overheads.ts`), los últimos
   * `MAX_CHAT_OVERHEADS`; ausente hasta el primero.
   */
  overheads?: readonly ChatOverhead[];
}
/** Pila ofrecida por este lado (`EMKO+<guid>|<cant>|<rareza>`). */
export interface ExchangeLocalItem {
  qty: number;
  /** Rareza en decimal tal cual llega; `null` si no viene. */
  rarity: number | null;
}
/** Pila ofrecida por el otro lado (`EmKO+<guid>|<cant>|<plantilla>|<efectos>|<rareza>`). */
export interface ExchangeDistantItem {
  qty: number;
  templateId: number;
  effects: readonly ItemEffect[];
  rarity: number | null;
}
/** Un lado del intercambio: pilas por guid (decimal) y kamas. */
export interface ExchangeSide<T> {
  items: ReadonlyMap<number, T>;
  kamas: number;
}
/** Banco o cofre abierto: objetos por guid del banco y kamas guardadas. */
export interface ExchangeStorage {
  items: ReadonlyMap<number, ItemInstance>;
  kamas: number;
}
export type ShopResultKind = "buyOk" | "buyError" | "sellOk" | "sellError";
/**
 * Intercambio (C4, sprint 20 T4, subconjunto del `ExchangeState` del sprint 22 T3 con sus
 * nombres; el 22 añade `npcId`, `shop` y `storage`). Reglas del reducer en el sprint 20, T4:
 * `ERK` crea `requested`, `ECK` pasa a `open`, cualquier movimiento pone `ready` a falso en los
 * dos lados, `EVa` deja `result: "done"`, `EV` deja `"cancelled"` y el paquete siguiente deja
 * `exchange = null`. Un `ERE<c>` guarda `lastError`; si no había intercambio, crea uno con
 * `phase: "closing"`, `result: "cancelled"` y `lastError`, que también se borra con el paquete
 * siguiente (por eso T9 observa cada cambio de estado, no solo el sondeo).
 */
export interface ExchangeState {
  type: number;
  peerId?: number;
  /** Id del actor PNJ de una tienda o venta (`ECK0|<actor>`, `ECK2|<actor>`; sprint 22 T3). */
  npcId?: number;
  /** Catálogo de la tienda de PNJ (`EL` con tipo 0). */
  shop?: readonly ShopEntry[];
  /** Contenido del banco o cofre (`EL` con tipo 5, luego `EsK`); guid decimal del banco. */
  storage?: ExchangeStorage;
  /** Tienda de un mercante (`ECK4`) o la propia (`ECK6`), sprint 47 H21. */
  merchant?: readonly MerchantEntry[];
  /** Pods del inventario de la montura (`Ew`, `ECK15`; sprint 47 H64). */
  mountPods?: { pods: number; max: number };
  /** Taller con cliente (`ECK12` artesano, `ECK13` cliente; sprint 48, H23; `state/secureCraft.ts`). */
  secureCraft?: SecureCraftState;
  /** Mercadillo (`ECK10` venta, `ECK11` compra; sprint 25 T5): existe mientras dure ese intercambio. */
  hdv?: HdvState;
  /** `EL` de un tipo aún sin interpretar (4, 6, 8, 15), tal cual (`docs/backlog.md`). */
  rawList?: string;
  /** Último resultado de `EBK`/`EBE`/`ESK`/`ESE`; `count` crece con cada uno. */
  shopResult?: { kind: ShopResultKind; count: number };
  phase: "requested" | "open" | "closing";
  requestedBy?: number;
  local: ExchangeSide<ExchangeLocalItem>;
  distant: ExchangeSide<ExchangeDistantItem>;
  ready: { local: boolean; distant: boolean };
  result?: "done" | "cancelled";
  /** Código de `ERE<c>` (`O`, `E`, `S`, `T`, `J`, `o`, `I`); `null` si no hubo. */
  lastError: string | null;
}
/**
 * Diálogo con PNJ (sprint 22 T2). `DCK` lo abre con `pending: true` (falta la pregunta), `DQ`
 * pone la pregunta y `pending: false`, `DR` enviado lo vuelve a poner en `true` y `DV` lo cierra.
 * `npcTemplateId` es `null` si el actor no es un PNJ (recaudador); `questionId`, `null` hasta
 * recibir el primer `DQ`.
 */
export interface DialogState {
  npcActorId: number;
  npcTemplateId: number | null;
  questionId: number | null;
  args: readonly string[];
  answers: readonly number[];
  pending: boolean;
}
/**
 * Funciones propias de Demonis (`YH*`, `ZHA`...). `heroTeam` (sprint 20) guarda las respuestas
 * `YHT` y los tickets `YHQ` (`state/heroTeam.ts`); el resto son marcas sueltas por conexión
 * (`heroesEnabled` del sprint 19, `prestige` del 28).
 */
export interface DemonisState {
  readonly heroTeam: HeroTeamState;
  /** Lecturas `YHV`/`YHM`/`YIS` del mercadillo, correladas por `reqId` (sprint 25 T5). */
  readonly hdv: DemonisHdvState;
  /** Taller de forjamagia moderno (sprint 26 T4); `null` fuera de un taller de forjamagia. */
  readonly fm: FmState | null;
  /** Logros del personaje (`ZHA`, sprint 27 T3). */
  readonly achievements: AchievementsState;
  /** Doble clase (`YDC`, sprint 28 T2); `null` hasta el primer `YDC`. */
  readonly dualClass: DualClassState | null;
  /** Prestigio (`ZPR`, sprint 28 T2); `null` hasta el primer `ZPR|S`. Lo lee el evento `prestige` de Héroes. */
  readonly prestige: PrestigeState | null;
  /** Tienda de puntos y apoyo (`EY*`, sprint 42). */
  readonly donations: DonationsState;
  /** Kolizeum con fantasmas y liga mensual (`YKZ|*`, sprints 44 y 45). */
  readonly league: LeagueState;
  /** Gladiatrool (`YGS`, sprint 29 T6): vista, espera de confirmación y errores. */
  readonly gladiatrool: GladiatroolState;
  /** Regla de apertura de la ventana Gladiatrool con cada `YGS` (sprint 29 T10). */
  readonly gladiatroolOpen: GladiatroolOpenState;
  /** Salidas de borde (`YEM`, sprint 29 T3); `null` sin `YEM` del mapa actual o en pelea. */
  readonly edges: EdgesState | null;
  /** Ids de grupo marcados como archimonstruo por `YAM` (sprint 29 T3). */
  readonly archimonsters: ReadonlySet<number>;
  /** Autopilot (`YAP`/`YED`/`YAC`, sprint 29 T3). */
  readonly autopilot: AutopilotState;
  readonly [flag: string]: unknown;
}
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
 * es el movimiento propio en pelea: su `GKK` no recibe `BN` (`game/GameClient.java:7415-7466`), así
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

export type { Actor, FightState, WorldSystemsState };

export interface SessionState {
  /**
   * Banderas del último `IH` (reemplaza la lista entera; `IH` vacío la deja en `[]`). Ausente hasta
   * el primero. Vive fuera de `party` porque el fantasma las recibe sin grupo.
   */
  highlights?: readonly MapHighlight[];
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
  /** `FightState.resultChallenges` de la última pelea (sprint 53, H79). */
  lastFightChallenges: readonly FightChallenge[];
  /** Reto a duelo pendiente en el que participa el personaje (`GA;900`). */
  duel: DuelState | null;
  stats: StatsState | null;
  inventory: InventoryState;
  spells: SpellsState;
  /** Oficios (`JS`/`JX`/`JO`/`JN`, sprint 21 T5). */
  jobs: JobsState;
  party: PartyState | null;
  /** Amigos, enemigos y gremio (sprint 23 T3). */
  social: SocialState;
  chat: ChatState;
  exchange: ExchangeState | null;
  dialog: DialogState | null;
  demonis: DemonisState;
  /** Sistemas del mundo (sprint 24; `state/world.ts`): zaap, casas y, en T3 y T4, el resto. */
  world: WorldSystemsState;
  /** Diario de misiones nativo (`QL`/`QS`, sprint 29 T2; `state/quests.ts`). */
  quests: QuestsState;
  /** Entrada al juego y al mapa (`eL`, `ZS`, `YRC`, `GDD`, `EW`; sprint 32 T4.1; `state/worldEntry.ts`). */
  worldEntry: WorldEntryState;
  pending: PendingState;
}
