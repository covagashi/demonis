/**
 * Estado de pelea de una sesión (contrato C4, ampliación del sprint 17, T1). Solo tipos y
 * constantes: el reducer es `fight/reducer.ts` (T5), los selectores `selectors/fight.ts` y las
 * intenciones `intents/fight.ts` (T6). Contrato completo, invariantes F1 a F8 e integración con
 * `actors`: `docs/fight.md`.
 *
 * Datos planos como el resto de `SessionState`: `Map`/`Set` solo donde el tipo dice `ReadonlyMap`
 * o `ReadonlySet`, y los reducers nunca mutan.
 */

import type { FightAction, FightResult } from "@dc/protocol";

export type {
  FightAction,
  FightDrop,
  FightResult,
  FightResultLine,
} from "@dc/protocol";

export type FightPhase = "placement" | "active" | "ended";

export type FightTeam = 0 | 1;

/**
 * Tipo de luchador a partir de su `ActorWire` de pelea (T5): `fighterPlayer` con id >= 0 →
 * `player`, con id < 0 → `double`; `fighterMonster` con gfx 8100 u 8101 → `prism`, si no
 * `monster`; `fighterCollector` → `collector`.
 */
export type FighterKind =
  | "player"
  | "monster"
  | "collector"
  | "prism"
  | "double";

/**
 * Datos de pelea de un luchador (`FightState.fighters`, clave = `id`). Su dibujo está en
 * `SessionState.actors` con el mismo id (ver «Integración con `actors`» en `docs/fight.md`).
 *
 * `hp`, `ap` y `mp` salen del `GM` de pelea y después de `GTM`; `hpMax` es `null` hasta el primer
 * `GTM` (Demonis no manda el máximo en el `GM`). `hidden` = invisible para este cliente (`GA;150`
 * o celda `-1` en `GTM`); `cell` conserva la última conocida.
 */
export interface FighterState {
  id: number;
  team: FightTeam;
  cell: number;
  dir: number;
  hp: number | null;
  hpMax: number | null;
  ap: number | null;
  mp: number | null;
  dead: boolean;
  hidden: boolean;
  ready: boolean;
  /** Estados de `GA;950` activos. */
  states: ReadonlySet<number>;
  /** Invocador, si llegó como invocación (`GA` 180, 181, 780, 147, 185, 2144); `null` si no. */
  summonedBy: number | null;
  /** Porteador (`GA` 50); `null` si no lo llevan. */
  carriedBy: number | null;
  kind: FighterKind;
}

/** Turno en curso (`GTS`); `total` es `null` si el `GTS` no lo trae (reincorporación). */
export interface FightTurn {
  actorId: number;
  total: number | null;
  /** `now` de la sesión al recibir el `GTS`. */
  startedAt: number;
  durationMs: number;
  /** Cuarto campo `1`: turno pasivo (no bajan enfriamientos). */
  passive: boolean;
}

/** Entidad controlada según `AB` (el Flash lo ignora; aquí se guarda para la UI). */
export interface FightControlledInfo {
  id: number;
  name: string;
  level: number;
  classId: number;
  gfx: number;
}

/** `XC<n>,<máx>|<id>;...`. */
export interface FightSummons {
  count: number;
  max: number;
  controllable: readonly number[];
}

/** Efecto de `GIE`, en el orden de llegada. */
export interface FightBuffEffect {
  effectId: number;
  targetId: number;
  values: readonly string[];
  turns: number;
  spellId: number;
  casterId: number | null;
}

/** Reto de la pelea (`Gd`, `GdOK`, `GdKO`). */
export interface FightChallenge {
  type: number;
  targetId: number | null;
  xpBonus: number;
  dropBonus: number;
  status: "running" | "ok" | "ko";
}

/** Trampa o glifo visible en una celda (`GDZ`). */
export interface FightZone {
  size: number;
  color: number;
}

/**
 * Lanzamientos de un luchador jugado (`FightState.spellCasts`, clave = id del luchador). El
 * reducer no tiene el lang (como el chat del sprint 16), así que el intervalo del lang no se
 * copia aquí: el enfriamiento efectivo lo calcula `spellCooldown` (`rules/spellCast.ts`, T4).
 *
 * - `perTurn` y `perTarget` (clave `"<hechizo>:<idObjetivo>"`) cuentan los lanzamientos de este
 *   turno; se vacían al empezar un turno no pasivo de ese luchador.
 * - `cooldowns`: enfriamientos explícitos (`SLA`, `SC<h>;<t>`) en turnos restantes; bajan 1 al
 *   empezar cada turno no pasivo de ese luchador y se borran al llegar a 0.
 * - `lastCast`: hechizo → valor de `ownTurns` cuando se lanzó (para el intervalo del lang).
 * - `ownTurns`: turnos no pasivos empezados por ese luchador en esta pelea.
 *
 * Un `SLA`/`SC` borra `lastCast` de ese hechizo; un lanzamiento (`GA;300`) borra su entrada de
 * `cooldowns`. Gana siempre lo último que llegó.
 */
export interface SpellCastState {
  perTurn: ReadonlyMap<number, number>;
  perTarget: ReadonlyMap<string, number>;
  cooldowns: ReadonlyMap<number, number>;
  lastCast: ReadonlyMap<number, number>;
  ownTurns: number;
}

/** Hitos de la pelea que no son una acción `GA`. */
export type FightMarker =
  | { t: "start" }
  | { t: "turnStart"; id: number; serial: number }
  | { t: "turnEnd"; id: number }
  | { t: "ready"; id: number; ready: boolean }
  /** `Gf<id>|<celda>`: celda enseñada al equipo o el objetivo de un reto (sprint 50, H43). */
  | { t: "flag"; id: number; cell: number }
  | { t: "end" };

/**
 * Evento de pelea para el sprint 18 (mensajes, animaciones) y el 20. `seq` crece de 1 en 1 por
 * pelea (`FightState.eventSeq` es el último asignado); se guardan los últimos `FIGHT_EVENTS_MAX`.
 * `actorId` es el actor del `GA` (o el id del hito); `null` si no hay.
 */
export interface FightEvent {
  seq: number;
  at: number;
  actorId: number | null;
  action: FightAction | FightMarker;
}

export const FIGHT_EVENTS_MAX = 300;
/** Un lanzamiento propio sin `GA;102 -0` se da por cerrado a los 1500 ms (decisión 6). */
export const FIGHT_CAST_CLOSE_MS = 1500;
/** `castSpell` se rechaza a menos de 500 ms del último `GR` (el servidor expulsa a 400 ms). */
export const FIGHT_READY_CAST_GUARD_MS = 500;
/** Duración de la animación de muerte del Flash (`GameActions.as:443`). */
export const FIGHT_DIE_ANIM_MS = 1500;

export interface FightState {
  /** `"<sessionId>:<mapId>:<contador por sesión>"`; el contador empieza en 1 y nunca se reinicia. */
  fightKey: string;
  phase: FightPhase;
  /** Sexto campo de `GJK`. */
  type: number;
  duel: boolean;
  /** Espectador (`GJK` cuarto campo); en `*` habla por el canal de equipo (sprint 16). */
  spectator: boolean;
  canCancel: boolean;
  /** `now + ms` de `GJK` si `ms > 0`; `null` si no. */
  placementEndsAt: number | null;
  /** `GP`; `null` hasta que llega. */
  myTeam: FightTeam | null;
  placementCells: readonly [readonly number[], readonly number[]];
  fighters: ReadonlyMap<number, FighterState>;
  turnOrder: readonly number[];
  turn: FightTurn | null;
  /** +1 en cada `GTS`, aunque repita el actor (sprint 20). Empieza en 0. */
  turnSerial: number;
  /** `AI`/`Aa` con id distinto del personaje; `null` = el propio. */
  controlledId: number | null;
  controlledInfo: FightControlledInfo | null;
  summons: FightSummons | null;
  effects: readonly FightBuffEffect[];
  challenges: readonly FightChallenge[];
  /** `GDZ` por celda. */
  zones: ReadonlyMap<number, FightZone>;
  /** `GDC` por celda (datos de 10 caracteres sin decodificar); sin entrada = la celda del mapa. */
  cellOverrides: ReadonlyMap<number, string>;
  spellCasts: ReadonlyMap<number, SpellCastState>;
  events: readonly FightEvent[];
  eventSeq: number;
  /** `GE`; `null` hasta el fin. */
  result: FightResult | null;
  /**
   * Energía perdida en la derrota: `Im034;<energía>` que llega en pelea antes del `GE`
   * (`onPlayerLoose`, `Fight.java:5172`, mandado antes que el `GE` de `:4917`; también al abandonar,
   * `:1695` y `:1815`, seguido de `GV`). `null` si no llegó.
   */
  energyLost: number | null;
  /**
   * Retos de la pelea congelados al llegar el `GE` (sprint 53, H79): el Flash los copia entonces a
   * `Game.results.challenges` (`GameIn.as:960`) y los enseña en «Bonus de retos».
   */
  resultChallenges: readonly FightChallenge[];
  /**
   * Opciones de la pelea de mi equipo (`Go`, sprint 47 H20): bloqueada, solo grupo, ayuda pedida y
   * espectadores admitidos (este último es de toda la pelea).
   */
  options: FightOptions;
}

export interface FightOptions {
  lock: boolean;
  partyOnly: boolean;
  help: boolean;
  spectators: boolean;
}

/**
 * Lo que la sesión debe enviar en pelea y aún no ha enviado (`PendingState.fight`). Vive fuera de
 * `FightState` porque `GC1` se debe también después de `GV`, con `fight === null`.
 */
export interface PendingFightState {
  /** `passTurn` aceptado y en cola hasta que no haya acuses ni lanzamiento abierto (decisión 6). */
  passQueued: boolean;
  /** `now` del `GA;300` propio aún sin `GA;102 -0`; `null` si no hay. */
  castOpenSince: number | null;
  /** Hay que enviar `GC1` en cuanto no queden acuses propios (decisión 7). */
  gameCreateDue: boolean;
  /** `now` del último `GR` enviado (`fightReady`). */
  lastReadyAt: number | null;
  /** Número de `GJK` recibidos en la sesión: el contador de `FightState.fightKey`. */
  fightCount: number;
}

/** Reto a duelo pendiente (`GA;900`): `from` reta a `to`. */
export interface DuelState {
  from: number;
  to: number;
}
