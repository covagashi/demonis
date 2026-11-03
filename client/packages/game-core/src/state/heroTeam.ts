/**
 * Datos del protocolo de equipo `YHT` y de los tickets `YHQ` (C4, ampliación del sprint 20, T1).
 * Solo tipos y constantes, sin dependencias: lo leen `state/types.ts` (`DemonisState.heroTeam`) y
 * `heroes/types.ts`, que lo reexporta. Contrato, invariantes I8 a I13 y firmas en
 * `docs/heroes.md`.
 *
 * Fuentes (en `Demonis/02-game/src/`): `feature/heroes/HeroTeamProtocol.java` (foto `read`,
 * `:45-77`; respuesta `YHT|<uuid>|<json>`, `:29-37`), `feature/heroes/HeroTeamActions.java`
 * (resultado de acción, `:28`; `grant`, `:84-90`; conjuntos y consumibles, `:136-143`) y
 * `feature/heroes/HeroQuestSync.java`.
 */

/** Acciones de `YHT|<uuid>|<acción>|<seq>|...` (`HeroTeamActions.java:70-81`). */
export type HeroTeamAction =
  | "grant"
  | "group"
  | "follow"
  | "travel"
  | "unfollow"
  | "loot-on"
  | "loot-off"
  | "world-follow"
  | "quickset"
  | "consume";

/** Acciones que admite un `grant` del maestro (`HeroTeamActions.java:86`). */
export type PlanAction =
  | "group"
  | "follow"
  | "travel"
  | "unfollow"
  | "loot-on"
  | "loot-off";

/** Tipo de petición `YHT` (`HeroTeamProtocol.java:21-33`). */
export type HeroTeamRequestKind =
  | "read"
  | "quests"
  | "sets"
  | "consumables"
  | "action";

/** `status` del resultado de acción (`HeroTeamActions.java:28`). */
export type ActionStatus =
  | "confirmed"
  | "already"
  | "refused"
  | "uncertain"
  | "partial";

/**
 * Motivo de un resultado que el `TeamClient` resuelve sin respuesta del servidor:
 * `busy` (17.ª pendiente), `timeout` (10 s sin respuesta), `fight` (acción en pelea),
 * `invalid` (argumentos o línea de más de 2048), `identity` (respuesta con `character` de otro
 * personaje o con `error`), `phase` (sesión sin personaje o fuera del mundo), `closed` (cliente
 * cerrado con la petición pendiente).
 */
export type HeroTeamLocalReason =
  | "busy"
  | "timeout"
  | "fight"
  | "invalid"
  | "identity"
  | "phase"
  | "closed";

/** Luchador de `fight.actorInfo` y `fight.nextInfo` (`HeroTeamProtocol.java:41-44`). */
export interface HeroTeamFighter {
  readonly id: number;
  readonly name: string;
  readonly summon: boolean;
  readonly dead: boolean;
}

/** Bloque `fight` de la foto (`HeroTeamProtocol.java:62-75`); `null` fuera de pelea. */
export interface HeroTeamFight {
  /** Uuid estable por pelea en el servidor (no es el `fightKey` del cliente). */
  readonly id: string;
  readonly state: number;
  readonly actor: number | null;
  readonly next: number | null;
  readonly spectator: boolean;
  readonly dead: boolean;
  readonly actorInfo: HeroTeamFighter | null;
  readonly nextInfo: HeroTeamFighter | null;
  readonly disconnected: boolean;
  readonly carried: boolean;
  readonly carrying: boolean;
}

/**
 * Foto `read` (`HeroTeamProtocol.java:45-77`) con los nombres y tipos del JSON. En pelea, `hp`,
 * `hpMax`, `pa` y `pm` son los del luchador. `master` (`:55-58`) es la única fuente del maestro
 * confirmado (I12): id del maestro si es esclavo, su propio id si tiene esclavos, si no `null`.
 */
export interface HeroTeamSnapshot {
  /** Id del personaje como cadena (`String.valueOf`). */
  readonly character: string;
  readonly name: string;
  readonly level: number;
  /** `System.currentTimeMillis()` del servidor. */
  readonly observedAt: number;
  readonly hp: number;
  readonly hpMax: number;
  readonly energy: number;
  readonly energyMax: number;
  readonly pods: number;
  readonly podsMax: number;
  /** Cadena decimal (puede pasar de 2^53 en teoría; no se convierte). */
  readonly kamas: string;
  /** Siempre `null` en la 1.8.102. */
  readonly job: unknown;
  readonly map: {
    readonly id: number;
    readonly x: number;
    readonly y: number;
  } | null;
  /** Ids de los miembros del grupo, ordenados. */
  readonly group: readonly number[];
  readonly chief: number | null;
  readonly master: number | null;
  /** `usesHeroWorldFollowing()`: el seguimiento a pie lo gestiona el cliente. */
  readonly worldManaged: boolean;
  /** `allowsHeroWorldTravel()`. */
  readonly worldFollowing: boolean;
  readonly cell: number | null;
  /** `null` o el motivo en francés (`HeroTeamActions.java:29-35`). */
  readonly worldBusy: string | null;
  readonly fight: HeroTeamFight | null;
  readonly pa: number | null;
  readonly pm: number | null;
}

/** Conjunto rápido de `sets` (`HeroTeamActions.java:142`). */
export interface HeroTeamSet {
  readonly number: number;
  readonly name: string;
  /** SHA-256 en hex. */
  readonly fingerprint: string;
}

/** Consumible permitido de `consumables` (`HeroTeamProtocol.java:26`; plantillas 468 y 580). */
export interface HeroTeamConsumable {
  /** Guid como cadena decimal. */
  readonly id: string;
  readonly template: number;
  readonly name: string;
  readonly quantity: number;
}

/**
 * Respuesta `YHT|<uuid>|<json>` ya interpretada. La guarda el reducer de `heroes.team`
 * (`demonis.heroTeam.replies`, T3) y la devuelve `TeamClient.request` (T3); los resultados que
 * el cliente resuelve sin servidor llevan `local` distinto de `null` y `raw === null`.
 *
 * - `json`: el JSON tal cual (`null` si no es JSON válido o pasa de 65 536 caracteres).
 * - `error`: el campo `error` del JSON (`HeroTeamProtocol.java:30, 37`) o, en un resultado local,
 *   el motivo en español.
 * - `status` y `message`: los del resultado de acción, `sets` o `consumables`; en la foto `read`
 *   son `null`. `message` llega en francés (lo traduce `translateServerMessage`) salvo en los
 *   resultados locales, que ya están en español (p. ej. `timeout`: `uncertain`, «Sin
 *   confirmación del servidor; no se repite»).
 */
export interface HeroTeamReply {
  readonly uuid: string;
  /** Reloj de la sesión al recibirla (o al resolverla en local). */
  readonly at: number;
  readonly raw: string | null;
  readonly json: unknown;
  readonly character: string | null;
  readonly status: ActionStatus | null;
  readonly message: string | null;
  readonly error: string | null;
  /** Solo en el `confirmed` de `grant` (`HeroTeamActions.java:91`). */
  readonly grant: string | null;
  readonly snapshot: HeroTeamSnapshot | null;
  readonly sets: readonly HeroTeamSet[] | null;
  readonly items: readonly HeroTeamConsumable[] | null;
  readonly local: HeroTeamLocalReason | null;
}

/** Ticket `YHQ|<idPersonajeOrigen>|<ticket>` recibido (`HeroQuestSync.java:37-62`). */
export interface HeroQuestTicket {
  readonly characterId: string;
  readonly ticket: string;
  /** Reloj de la sesión al recibirlo. */
  readonly at: number;
}

/** `SessionState.demonis.heroTeam`. Lo crea `createInitialState` vacío y lo llena T3. */
export interface HeroTeamState {
  /** Por uuid, en orden de llegada; como mucho `HERO_TEAM_LIMITS.replies` (FIFO). */
  readonly replies: ReadonlyMap<string, HeroTeamReply>;
  /** Como mucho `HERO_TEAM_LIMITS.questTickets` (FIFO). */
  readonly questTickets: readonly HeroQuestTicket[];
}

/** Límites del protocolo y de los orquestadores (sprint 20, «Contexto mínimo»). */
export const HERO_TEAM_LIMITS = Object.freeze({
  replies: 32,
  questTickets: 8,
  /** Peticiones pendientes por `TeamClient`; la 17.ª se rechaza con `busy`. */
  pending: 16,
  /** Sin respuesta en este plazo: `uncertain` sin reenvío. */
  timeoutMs: 10_000,
  /** Hueco mínimo entre dos `read` del mismo personaje (`HeroTeamProtocol.java:35`). */
  readGapMs: 400,
  /** Línea C→S máxima (`HeroTeamProtocol.java:20`). */
  lineMax: 2048,
  /** JSON S→C máximo que se interpreta. */
  jsonMax: 65_536,
  uuidLength: 36,
  /** Validez de un `grant` en el servidor (`HeroTeamActions.java:25`). */
  grantMs: 30_000,
  /** Destinatarios por `grant` (`HeroTeamActions.java:88`). */
  grantTargets: 8,
  /** Validez de un plan preparado en el cliente (`team-actions.cjs`). */
  planMs: 60_000,
  /** Refresco del panel abierto (pregunta abierta 5). */
  dashboardRefreshMs: 10_000,
  /** Separación entre seguidores al repartir una ruta. */
  followStaggerMs: 45,
  /** Sin asentarse en este plazo: «Suspendido: resultado incierto». */
  followSettleMs: 20_000,
  /** Sondeo de la transferencia y sus intentos por etapa. */
  transferPollMs: 200,
  transferAttempts: 40,
  transferMaxStacks: 5000,
  /** Separación entre comandos de respaldo (antiflood del chat). */
  commandGapMs: 1000,
});

/** Uuid de petición válido (`HeroTeamProtocol.java:20`). */
export const HERO_TEAM_UUID_RE = /^[0-9a-f-]{36}$/;
