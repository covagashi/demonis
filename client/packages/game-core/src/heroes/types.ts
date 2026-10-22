/**
 * Contrato del módulo Héroes (sprint 19, T1). Tipos y constantes; las funciones viven en
 * `manager.ts`, `events.ts`, `card.ts`, `persistence.ts`, `controls.ts`, `audio.ts` y
 * `launcher.ts`. Arquitectura, invariantes I1 a I7 y reparto por tarea en `docs/heroes.md`.
 *
 * Fuente de las reglas: `Demonis/03-retro/heroes/session-manager.cjs` (`HeroesSessions`),
 * `roster-store.cjs`, `team-preferences.cjs`, `team-compositions.cjs` y `comfort-settings.cjs`
 * (D §2.3 a §2.7), reescritas en TypeScript propio.
 */

import type { Clock } from "../clock";
import type { LangData } from "../lang/types";
import type { Session } from "../session/createSession";
import type { SessionState } from "../state/types";
import type { SessionId } from "../transport";

export type { SessionId };

// ---------------------------------------------------------------------------------------------
// Identidad y límites
// ---------------------------------------------------------------------------------------------

/** Sesión principal: existe siempre, también con el modo Héroes apagado. */
export const PRIMARY_SESSION_ID: SessionId = "h1";

/** Huecos en orden (`h1` a `h8`); el orden de hueco es el de esta lista. */
export const HERO_SESSION_IDS: readonly SessionId[] = Object.freeze([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "h8",
]);

/**
 * Perfil fijo de cada hueco (las 8 claves de `profile-slots.json`, D §2.1): `h1` ↔ `primary-1`,
 * `hN` ↔ `secondary-N`.
 */
export const HERO_PROFILE_KEYS: Readonly<Record<SessionId, string>> =
  Object.freeze({
    h1: "primary-1",
    h2: "secondary-2",
    h3: "secondary-3",
    h4: "secondary-4",
    h5: "secondary-5",
    h6: "secondary-6",
    h7: "secondary-7",
    h8: "secondary-8",
  });

export const PRIMARY_PROFILE_KEY = "primary-1";

/** Clave de perfil válida (secretos, roster, composiciones). */
export const PROFILE_KEY_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Id de personaje como cadena (`expectedCharacter`, composiciones, preferencias). */
export const CHARACTER_ID_RE = /^\d{1,10}$/;

/** Límites exactos de D §2.3 y §2.7. */
export const HEROES_LIMITS = Object.freeze({
  /** Sesiones a la vez contando la principal (`new HeroesSessions({limit:8})`, R §8.5). */
  sessions: 8,
  label: 80,
  characterId: 40,
  characterName: 80,
  map: 60,
  actorId: 40,
  prestigeMax: 100,
  /** Avisos que guarda `snapshot().notices`. */
  notices: 5,
  compositions: 20,
  compositionName: 60,
  compositionMembers: 8,
  quickSets: 16,
  quickSetLabel: 60,
  quickSetEntries: 8,
  quickSetName: 80,
  groups: 16,
  groupName: 40,
  preferencesSelected: 8,
  followMembers: 64,
  /** Longitud máxima del secreto guardado (`secrets.set`, T5). */
  secret: 4096,
});

// ---------------------------------------------------------------------------------------------
// Filas y eventos del gestor (D §2.3)
// ---------------------------------------------------------------------------------------------

export type HeroStatus = "disconnected" | "connecting" | "connected";

export interface HeroCharacter {
  /** Id del personaje como cadena (≤ 40). */
  readonly id: string;
  /** ≤ 80. */
  readonly name: string;
  readonly classId: number | null;
  readonly level: number | null;
  /** Entero 0..100 o `null`. */
  readonly prestige: number | null;
  readonly portraitId: number | null;
  /** Id del mapa como cadena (≤ 60) o `""`. */
  readonly map: string;
}

export interface HeroTurn {
  readonly actorId: string;
  /** `sequence` del evento `turn-start` que abrió el turno. */
  readonly sequence: number;
}

export interface HeroRow {
  readonly id: SessionId;
  readonly profileKey: string;
  /** ≤ 80. */
  readonly label: string;
  readonly primary: boolean;
  /** La sesión tiene un enlace abierto por el gestor (o la principal enlazada al crearla). */
  readonly attached: boolean;
  /** Sube en cada `connect` y cada `disconnect`; los eventos de otro `epoch` se descartan. */
  readonly epoch: number;
  /** Última `sequence` aceptada en este `epoch`. */
  readonly sequence: number;
  readonly status: HeroStatus;
  readonly character: HeroCharacter | null;
  readonly fight: boolean;
  readonly turn: HeroTurn | null;
  /**
   * Código del último `connection-error` (mensaje con el que rechazó el `opener`); `null` al
   * volver a conectar. Ampliación de T1 para la tarjeta «Error de conexión: <motivo>» (T8).
   */
  readonly lastError: string | null;
}

/** Tipos de evento que acepta `receive`, en el orden de la tabla de reglas. */
export const HERO_EVENT_TYPES = Object.freeze([
  "character",
  "prestige",
  "world",
  "fight-start",
  "fight-end",
  "turn-start",
  "turn-end",
  "disconnect",
] as const);

export type HeroEventType = (typeof HERO_EVENT_TYPES)[number];

/**
 * Evento de una sesión hacia el gestor. `sequence` es entero seguro y estrictamente creciente
 * dentro de un `epoch` (I2). `receive` lo valida en tiempo de ejecución aunque el tipo lo diga.
 */
export type HeroEvent =
  | {
      readonly type: "character";
      readonly sequence: number;
      /** Id del personaje como cadena. */
      readonly characterId: string;
      readonly name: string;
      /** `-1` del morph llega como `null`. */
      readonly classId: number | null;
      readonly level: number | null;
      /** Opcional: solo si el estado lo conoce (sprint 28). */
      readonly prestige?: number | null;
      readonly portraitId: number | null;
      /** Id del mapa como cadena o `""`. */
      readonly map: string;
    }
  | {
      readonly type: "prestige";
      readonly sequence: number;
      readonly characterId: string;
      readonly prestige: number;
    }
  | { readonly type: "world"; readonly sequence: number; readonly map: string }
  | { readonly type: "fight-start"; readonly sequence: number }
  | { readonly type: "fight-end"; readonly sequence: number }
  | {
      readonly type: "turn-start";
      readonly sequence: number;
      readonly actorId: string;
      readonly controllable: boolean;
    }
  | {
      readonly type: "turn-end";
      readonly sequence: number;
      readonly actorId: string;
    }
  | { readonly type: "disconnect"; readonly sequence: number };

export type HeroNoticeKind =
  | "turn-active"
  | "fight-start"
  | "fight-end"
  | "disconnected"
  | "connection-error";

/**
 * Aviso del gestor (`app-main.cjs`, `manager.on('notice')`). `text` ya formateado en español:
 * «Te toca: <nombre>», «Combate empezado», «Combate terminado», «Desconexión», «Error de
 * conexión», con el nombre del personaje (o la etiqueta) que corresponda.
 */
export interface HeroNotice {
  readonly kind: HeroNoticeKind;
  readonly sessionId: SessionId;
  /** Nombre del personaje o, sin personaje, la etiqueta de la fila. */
  readonly name: string;
  readonly text: string;
  /** `clock.now()` al emitirlo. */
  readonly at: number;
  /** Solo en `connection-error`: código con el que rechazó el `opener`. */
  readonly detail?: string;
}

/** Textos de los avisos, sin el nombre. */
export const HERO_NOTICE_TEXTS: Readonly<Record<HeroNoticeKind, string>> =
  Object.freeze({
    "turn-active": "Te toca",
    "fight-start": "Combate empezado",
    "fight-end": "Combate terminado",
    disconnected: "Desconexión",
    "connection-error": "Error de conexión",
  });

/** Payload del evento `prestige` del gestor. */
export interface HeroPrestigeChange {
  readonly sessionId: SessionId;
  readonly characterId: string;
  readonly prestige: number;
}

export type HeroState =
  | "disconnected"
  | "turnActive"
  | "turnWaiting"
  | "fight"
  | "waiting"
  | "world";

export const HERO_STATE_LABELS: Readonly<Record<HeroState, string>> =
  Object.freeze({
    disconnected: "Desconectado",
    turnActive: "Turno activo",
    turnWaiting: "Turno en espera",
    fight: "Combate",
    waiting: "En espera",
    world: "Mundo",
  });

export interface HeroSessionView extends HeroRow {
  readonly state: HeroState;
}

/**
 * Foto inmutable del gestor. `snapshot()` devuelve el mismo objeto mientras no haya cambio (apto
 * para `useSyncExternalStore`). `sessions` va en orden de hueco; `notices`, del más antiguo al
 * más reciente (como mucho `HEROES_LIMITS.notices`).
 */
export interface HeroesSnapshot {
  readonly enabled: boolean;
  readonly autoSwitch: boolean;
  readonly locked: boolean;
  readonly activeId: SessionId | null;
  readonly lastConsultedId: SessionId | null;
  readonly servingId: SessionId | null;
  readonly limit: number;
  readonly queue: readonly SessionId[];
  readonly notices: readonly HeroNotice[];
  readonly sessions: readonly HeroSessionView[];
}

// ---------------------------------------------------------------------------------------------
// Gestor
// ---------------------------------------------------------------------------------------------

export interface OpenerArgs {
  readonly id: SessionId;
  /** `epoch` de esta conexión: el que el host pasa a `receive` (I2). */
  readonly epoch: number;
  readonly profileKey: string;
  readonly resume: boolean;
  /** Personaje a elegir en `charPick`; solo si cumple `CHARACTER_ID_RE`, si no `null`. */
  readonly expectedCharacter: string | null;
}

/**
 * Abre la sesión y hace el login. Resuelve cuando la sesión entra en `world` o se para a esperar
 * al usuario (sin secreto, servidor o personaje ambiguos); rechaza con un `Error` cuyo `message`
 * es el código (`AlEf`, `AlEb`, `AlEk…`, `AlEd`, `AlEv`, `AXE…`, `ASE`, o un
 * `TransportOpenErrorCode`). Nunca reintenta (I4).
 */
export type HeroOpener = (args: OpenerArgs) => Promise<void>;
/**
 * Cierra el enlace de la sesión `id` correspondiente a la conexión `epoch` (la que el `opener`
 * recibió); si ya hay una conexión más nueva de la misma fila, no hace nada. No debe rechazar;
 * si lo hace, el gestor lo ignora.
 */
export type HeroCloser = (id: SessionId, epoch: number) => Promise<void>;

export interface ConnectOptions {
  readonly resume?: boolean;
  /** `true`: no selecciona la sesión al conectar. */
  readonly background?: boolean;
  readonly expectedCharacter?: string;
}

export interface HeroesManagerOptions {
  /** Por defecto y como máximo `HEROES_LIMITS.sessions` (8). */
  readonly limit?: number;
  readonly opener: HeroOpener;
  readonly closer: HeroCloser;
  /** Hora de los avisos (C4: nunca `Date.now()`). */
  readonly clock: Clock;
}

export interface HeroesManagerEvents {
  change: (snapshot: HeroesSnapshot) => void;
  notice: (notice: HeroNotice) => void;
  prestige: (change: HeroPrestigeChange) => void;
}

/**
 * Reglas exactas de D §2.3 (tabla del sprint 19). Los métodos que «lanzan» lo hacen de forma
 * síncrona con un `Error`; `connect` comprueba sus precondiciones antes de devolver la promesa,
 * que nunca rechaza (un fallo del `opener` se convierte en `connection-error`).
 * El gestor nunca envía paquetes ni ve credenciales (I1).
 */
export interface HeroesManager {
  readonly enabled: boolean;
  readonly limit: number;
  /** Crea `h1` (principal, `epoch=1`, `connecting`, enlazada) y la hace activa. Devuelve `"h1"`. */
  attachPrimary(label?: string): SessionId;
  enable(): void;
  /** Crea la siguiente `hN` libre, desconectada y con `epoch=0`. Nunca conecta. */
  add(label: string): SessionId;
  connect(id: SessionId, options?: ConnectOptions): Promise<void>;
  select(id: SessionId): void;
  setAutoSwitch(value: boolean): void;
  setLocked(value: boolean): void;
  /** `true` si aceptó el evento. Nunca lanza. */
  receive(id: SessionId, epoch: number, event: HeroEvent): boolean;
  /** Acción de desconectar: aplica la regla y después llama a `closer(id)`. */
  disconnect(id: SessionId): void;
  /** Lanza si es la principal. */
  remove(id: SessionId): void;
  disable(): void;
  close(): void;
  snapshot(): HeroesSnapshot;
  on<K extends keyof HeroesManagerEvents>(
    event: K,
    cb: HeroesManagerEvents[K],
  ): () => void;
}

// ---------------------------------------------------------------------------------------------
// Tarjeta (T3)
// ---------------------------------------------------------------------------------------------

/** Contexto de `selectHeroCard`: el lang de la app (como `selectBannerSheet`) y la hora. */
export interface HeroCardContext {
  readonly lang: LangData;
  /** Para la vida regenerada de `selectDisplayedHp`. */
  readonly now: number;
}

export interface HeroGauge {
  readonly value: number;
  readonly max: number;
}

/** Datos de la tarjeta de un héroe; lo que falte es `null`, nunca excepción. */
export interface HeroCard {
  /** Fase de la sesión: la tarjeta deduce «Elige servidor», «Elige personaje»... (T8). */
  readonly phase: SessionState["phase"];
  readonly name: string | null;
  readonly className: string | null;
  readonly level: number | null;
  readonly serverName: string | null;
  readonly mapId: number | null;
  readonly coords: { readonly x: number; readonly y: number } | null;
  readonly hp: HeroGauge | null;
  readonly energy: HeroGauge | null;
  readonly pods: HeroGauge | null;
  readonly kamas: number | null;
  readonly inFight: boolean;
}

// ---------------------------------------------------------------------------------------------
// Persistencia (T4, D §2.7)
// ---------------------------------------------------------------------------------------------

export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

export interface RosterSlot {
  readonly profileKey: string;
  /** ≤ 80; al guardar con personaje, su nombre. */
  readonly label: string;
  readonly serverId?: number;
  /** `CHARACTER_ID_RE`. */
  readonly characterId?: string;
}

export interface CompositionMember {
  readonly profileKey: string;
  /** `CHARACTER_ID_RE`. */
  readonly character: string;
  /** ≤ 80. */
  readonly label: string;
}

export interface QuickSetEntry extends CompositionMember {
  /** 1..80. */
  readonly name: string;
}

export interface QuickSet {
  /** 1..60. */
  readonly label: string;
  /** ≤ 8, todos miembros de la composición. */
  readonly sets: readonly QuickSetEntry[];
}

export interface CompositionGroup {
  /** ≤ 40. */
  readonly name: string;
  readonly members: readonly CompositionMember[];
}

export interface Composition {
  /** 1..60, recortado. */
  readonly name: string;
  /** 1..8, sin `profileKey` repetidos, con la principal incluida. */
  readonly members: readonly CompositionMember[];
  readonly master: CompositionMember | null;
  /** ≤ 16. */
  readonly quickSets: readonly QuickSet[];
  /** ≤ 16; se filtran los miembros que no son de la composición. */
  readonly groups: readonly CompositionGroup[];
  readonly loot: boolean;
  readonly autoSwitch: boolean;
}

/** Valor de `heroes.roster` (C2). */
export interface HeroesRoster {
  readonly version: 1;
  readonly schemaRevision: 2;
  readonly slots: readonly RosterSlot[];
  /** ≤ 20. */
  readonly compositions: readonly Composition[];
}

export interface HeroRef {
  readonly profile: string;
  readonly character: string;
}

export interface FollowMember extends HeroRef {
  readonly enabled: boolean;
}

export type FollowFormation =
  | "compact"
  | "circle"
  | "spread"
  | "line"
  | "cross";
export type FollowGraphics = "complete" | "light" | "performance" | "legacy";

export interface HeroesFollow {
  readonly enabled: boolean;
  readonly resume: boolean;
  readonly formation: FollowFormation;
  readonly graphics: FollowGraphics;
  /** ≤ 64. */
  readonly members: readonly FollowMember[];
}

export interface PreferenceGroup {
  readonly name: string;
  readonly members: readonly HeroRef[];
}

/** Valor de `heroes.preferences` (C2). El sprint 20 usa `follow`; aquí solo se valida. */
export interface HeroesPreferences {
  readonly version: 1;
  /** ≤ 8. */
  readonly selected: readonly HeroRef[];
  /** Maestro previsto. */
  readonly master: HeroRef | null;
  /** ≤ 16. */
  readonly groups: readonly PreferenceGroup[];
  readonly loot: boolean;
  readonly follow: HeroesFollow;
}

export type PortraitModifier = "Ctrl" | "Alt" | "Shift" | "disabled";

/** Valor de `heroes.controls` (C2). Cada atajo es `""` (desactivado) o `Mod+...+Tecla`. */
export interface HeroesControls {
  readonly next: string;
  readonly previous: string;
  readonly last: string;
  readonly leader: string;
  readonly portraitModifier: PortraitModifier;
  /** Exactamente 8: hueco 1 a hueco 8. */
  readonly slots: readonly string[];
}

/** Claves de C2 que toca el módulo. */
export type HeroesStoreKey =
  | "heroes.roster"
  | "heroes.preferences"
  | "heroes.controls";

/** Lo que `heroesStore` necesita de `window.dc.store` (C2); `dc.store` encaja tal cual. */
export interface HeroesStoreBackend {
  get(key: HeroesStoreKey): Promise<unknown>;
  set(key: HeroesStoreKey, value: unknown): Promise<void>;
}

export interface HeroesStoreLoad {
  readonly roster: HeroesRoster;
  readonly preferences: HeroesPreferences;
  readonly controls: HeroesControls;
  /**
   * Error por clave si el valor guardado no es válido (o la lectura falló): se usa el valor por
   * defecto en memoria y el fichero no se toca («Ajustes de equipo no válidos; el fichero se
   * conserva»).
   */
  readonly errors: Partial<Record<HeroesStoreKey, string>>;
}

/** Guardar siempre pasa por el validador; un valor inválido no se escribe. */
export interface HeroesStore {
  load(): Promise<HeroesStoreLoad>;
  saveRoster(value: HeroesRoster): Promise<ParseResult<HeroesRoster>>;
  savePreferences(
    value: HeroesPreferences,
  ): Promise<ParseResult<HeroesPreferences>>;
  saveControls(value: HeroesControls): Promise<ParseResult<HeroesControls>>;
}

// ---------------------------------------------------------------------------------------------
// Atajos (T4 y T6, D §2.5)
// ---------------------------------------------------------------------------------------------

/**
 * Lo mínimo de una pulsación (regla 6 de capas: nada del DOM en `game-core`). Un
 * `KeyboardEvent` encaja tal cual.
 */
export interface ShortcutKey {
  /** `KeyboardEvent.code`: `ArrowLeft`, `Digit1`, `KeyA`, `F5`, `PageUp`... */
  readonly code: string;
  readonly keyCode?: number;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/** Resultado de `matchShortcut`: una acción o el hueco 1..8. */
export type ShortcutAction = "last" | "leader" | "next" | "previous" | number;

/** Reservado: abre o cierra el panel; no editable. */
export const HEROES_PANEL_SHORTCUT = "Alt+H";

// ---------------------------------------------------------------------------------------------
// Audio (T6, D §2.6)
// ---------------------------------------------------------------------------------------------

export type AudioBus = "music" | "sfx" | "ambient";

export interface AudioRoute {
  readonly sessionId: SessionId;
  readonly bus: AudioBus;
}

// ---------------------------------------------------------------------------------------------
// Lanzador (T5)
// ---------------------------------------------------------------------------------------------

/** Secreto guardado por perfil (JSON cifrado con `safeStorage`, C2). Nunca sale del lanzador. */
export interface HeroSecret {
  readonly v: 1;
  readonly account: string;
  readonly password: string;
}

/** `window.dc.secrets` (C2) en lectura; devuelve la cadena JSON de `HeroSecret`. */
export interface HeroSecretsSource {
  get(profileKey: string): Promise<string | undefined>;
}

/**
 * Sesiones del host (T7). El lanzador nunca abre sockets: crea la sesión aquí y la sesión abre
 * su enlace con `Transport.open`, que pasa por la cola antiflood (C1).
 */
export interface HeroSessionPort {
  /** Crea (o recrea tras un cierre) la sesión `id` para la conexión `epoch` y la suscribe. */
  create(id: SessionId, epoch: number): Session;
  get(id: SessionId): Session | undefined;
  /** Cierra el enlace y libera la sesión (`dispose`). */
  release(id: SessionId): void;
}

export interface HeroLauncherDeps {
  readonly manager: HeroesManager;
  readonly sessions: HeroSessionPort;
  readonly secrets: HeroSecretsSource;
  /** Roster vigente (servidor y personaje guardados por perfil). */
  readonly roster: () => HeroesRoster;
  readonly clock: Clock;
}

/**
 * El gestor se crea antes que el lanzador, así que su `opener` y su `closer` delegan en estos:
 * `createHeroesManager({ opener: (a) => launcher.opener(a), closer: (id, epoch) => launcher.closer(id, epoch), ... })`.
 */
export interface HeroLauncher {
  opener: HeroOpener;
  closer: HeroCloser;
  /**
   * Conecta en orden los perfiles con fila en el gestor y desconectados, sin esperar a que uno
   * entre al mundo para empezar el siguiente; `background: true` salvo el primero.
   * `expectedCharacters` (perfil → id de personaje, p. ej. los miembros de una composición) pasa
   * como `expectedCharacter` de `connect` y manda sobre el `characterId` guardado en el hueco.
   */
  connectTeam(
    profileKeys: readonly string[],
    expectedCharacters?: ReadonlyMap<string, string>,
  ): Promise<void>;
  /** Al activar el modo Héroes: `heroesEnable` a cada sesión que ya pasó por `ASK` (I7). */
  enableAll(): void;
  /** Suelta las suscripciones del lanzador. */
  dispose(): void;
}
