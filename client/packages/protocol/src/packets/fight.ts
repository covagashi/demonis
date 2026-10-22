import type { FamilyEntry } from "../entry";

/**
 * Familia `fight` y `map.cellOverride` (sprint 17). T1 fija los tipos; T2 escribe los parsers y
 * llena `FIGHT_ENTRIES`. Formatos exactos: `sprints/sprint-17-combate-nucleo.md`, «Paquetes S→C
 * de pelea» y «Fin de pelea»; contrato: `docs/fight.md`. Fuentes relativas a `02-game/src/`.
 */

/**
 * `GJK<estado>|<cancelar>|<duelo>|<espectador>|<msColocación>|<tipo>`
 * (`common/SocketManager.java:484-495`). `state` 2 = colocación, 3 = en curso (reincorporación).
 */
export interface FightJoinPacket {
  kind: "fight.join";
  state: number;
  canCancel: boolean;
  duel: boolean;
  spectator: boolean;
  placementMs: number;
  fightType: number;
}

/**
 * `GP<celdasEquipo0>|<celdasEquipo1>|<miEquipo>`, celdas en códigos de 2 caracteres
 * (`codeToCell`, sprint 11; `SocketManager.java:497-508`).
 */
export interface FightPlacesPacket {
  kind: "fight.places";
  teams: readonly [readonly number[], readonly number[]];
  myTeam: number;
}

/** `GIC|<id>;<celda>;1[|...]` con `|` final opcional (`SocketManager.java:629-638,824-869`). */
export interface FightPositionsPacket {
  kind: "fight.positions";
  entries: readonly { id: number; cell: number }[];
}

/** `GICe`: colocación rechazada. */
export interface FightPositionErrorPacket {
  kind: "fight.positionError";
}

/** `GR<0|1><id>` (`SocketManager.java:721-738`). */
export interface FightReadyPacket {
  kind: "fight.ready";
  ready: boolean;
  id: number;
}

/** `GS` (`SocketManager.java:871-888`). */
export interface FightStartPacket {
  kind: "fight.start";
}

/** `GTL|<id>|<id>...`; entradas vacías ignoradas (`fight/Fight.java:6977-6984`). */
export interface FightTurnListPacket {
  kind: "fight.turnList";
  ids: readonly number[];
}

/**
 * `GTS<id>|<ms>[|<turnoTotal>][|1]` (`SocketManager.java:946-958`). `total` es `null` si falta
 * (reincorporación); `passive` = cuarto campo `1`.
 */
export interface FightTurnStartPacket {
  kind: "fight.turnStart";
  id: number;
  durationMs: number;
  total: number | null;
  passive: boolean;
}

/** `GTF<id>` (`SocketManager.java:1127-1139`). */
export interface FightTurnEndPacket {
  kind: "fight.turnEnd";
  id: number;
}

/** `GTR<id>` (`SocketManager.java:1142-1153`). No se contesta (decisión 5). */
export interface FightTurnReadyPacket {
  kind: "fight.turnReady";
  id: number;
}

/** Entrada de `GTM`: `<id>;1` (muerto) o `<id>;0;<pv>;<pa>;<pm>;<celda>;;<pvMax>`. */
export type FightTurnStatsEntry =
  | { id: number; dead: true }
  | {
      id: number;
      dead: false;
      hp: number;
      ap: number;
      mp: number;
      /** `null` si la celda es `-1` (invisible para este cliente). */
      cell: number | null;
      hpMax: number;
    };

/** `GTM|<entrada>|...`, lista completa (`SocketManager.java:906-930`; `Game.as:427-511`). */
export interface FightTurnStatsPacket {
  kind: "fight.turnStats";
  entries: readonly FightTurnStatsEntry[];
}

/** `GAS<id>` (`SocketManager.java:988-1000`). */
export interface FightActionsStartPacket {
  kind: "fight.actionsStart";
  id: number;
}

/** `GAF<n>|<id>` (`SocketManager.java:1102-1109`; `Fight.java:7090-7106`). No se acusa (decisión 4). */
export interface FightActionsEndPacket {
  kind: "fight.actionsEnd";
  n: number;
  id: number;
}

/**
 * `GIE<efecto>;<objetivo>;<v1>;<v2>;<v3>;<v4>;<turnos>;<hechizo>[;<lanzador>]`; `values` son
 * v1 a v4 como texto (pueden ir vacíos) (`SocketManager.java:1192-1235`).
 */
export interface FightEffectPacket {
  kind: "fight.effect";
  effectId: number;
  targetId: number;
  values: readonly [string, string, string, string];
  turns: number;
  spellId: number;
  casterId: number | null;
}

/**
 * `Gd<tipo>;<conObjetivo 1|0>;<idObjetivo o vacío>;<xp%>;0;<drop%>;0;` (`fight/Challenge.java:104-114`).
 * `targetId` es `null` si el campo va vacío.
 */
export interface FightChallengePacket {
  kind: "fight.challenge";
  type: number;
  targetId: number | null;
  xpBonus: number;
  dropBonus: number;
}

/**
 * `GdOK<tipo>` / `GdKO<tipo>[;<culpable>;<turno>]` (`Challenge.java:70-101`). `culprit` va
 * decodificado de `%XX` (el servidor lo codifica con `URLEncoder`); `null` si falta.
 */
export interface FightChallengeResultPacket {
  kind: "fight.challengeResult";
  type: number;
  success: boolean;
  culprit: string | null;
  failedTurn: number | null;
}

/**
 * `GDZ<+|-><celda>;<tamaño>;<color>[|<+|-><celda>;<tamaño>;<color>...]`: trampa o glifo visible.
 * Los glifos de zona mandan una entrada por celda separadas por `|` (`fight/traps/Glyph.java:90-135`;
 * `Trap.java:80-100`; `SocketManager.java:1354-1366`).
 */
export interface FightZonePacket {
  kind: "fight.zone";
  entries: readonly {
    add: boolean;
    cell: number;
    size: number;
    color: number;
  }[];
}

/** Botín de una línea de `GE`: `<plantilla>~<cantidad>[~<rareza>]` (`Fight.java:6355-6390`). */
export interface FightDrop {
  templateId: number;
  quantity: number;
  rarity: number | null;
}

/** Línea de `GE` con `tipo 0` (desafío, PvM, PvT). Campos vacíos = 0. */
export interface FightResultXpLine {
  kind: "xp";
  /** 2 ganador, 0 perdedor, 5 recaudador. */
  result: 0 | 2 | 5;
  id: number;
  /** Nombre del personaje, o id de plantilla del monstruo en texto. */
  name: string;
  level: number;
  /** Campo 4 (Demonis manda 0; el Flash lo lee como gfx). */
  bonus: number;
  dead: boolean;
  xpMin: number;
  xp: number;
  xpMax: number;
  xpWon: number;
  xpGuild: number;
  xpMount: number;
  drops: readonly FightDrop[];
  kamas: number;
}

/** Línea de `GE` con `tipo 1` (agresión, conquista), índices del Flash (`GameIn.as:1040-1060`). */
export interface FightResultHonorLine {
  kind: "honor";
  result: 0 | 2 | 5;
  id: number;
  name: string;
  level: number;
  bonus: number;
  dead: boolean;
  honorMin: number;
  honor: number;
  honorMax: number;
  honorWon: number;
  grade: number;
  dishonor: number;
  dishonorWon: number;
  /** Campo 13; Demonis lo deja vacío: `null`. */
  alignment: number | null;
  drops: readonly FightDrop[];
  kamas: number;
  xpMin: number;
  xp: number;
  xpMax: number;
  xpWon: number;
}

/** Línea de cofre `6;<drops>;<kamas>`. */
export interface FightResultChestLine {
  kind: "chest";
  drops: readonly FightDrop[];
  kamas: number;
}

export type FightResultLine =
  | FightResultXpLine
  | FightResultHonorLine
  | FightResultChestLine;

/** Contenido de `GE` (ver «Fin de pelea» del sprint 17). */
export interface FightResult {
  durationMs: number;
  /** `;<estrellas>` del primer campo; `null` si no viene. */
  stars: number | null;
  initiatorId: number;
  type: 0 | 1;
  lines: readonly FightResultLine[];
}

/**
 * `GE<duraciónMs>[;<estrellas>]|<idIniciador>|<tipo>|<línea>|...`; el `|` final no da línea
 * (`Fight.java:5251-5264,6534-6547,6614-6622,6677-6679`).
 */
export interface FightEndPacket extends FightResult {
  kind: "fight.end";
}

/** `GV`: salir de la vista de pelea sin `GE` (`SocketManager.java:970-974`). */
export interface FightLeavePacket {
  kind: "fight.leave";
}

/** `FC` de Demonis; solo se registra (`Fight.java:1376-1388`; `game/GameClient.java:7491`). */
export interface FightClosedNoticePacket {
  kind: "fight.closedNotice";
}

/**
 * `GDC<celda>[;<datos10>;][|<celda>[;<datos10>;]...]`: redibujo de celdas (trampas y glifos).
 * `data` es `null` sin datos (vuelve el aspecto original) (`SocketManager.java:1393-1400`;
 * `Glyph.java:90-135`).
 */
export interface MapCellOverridePacket {
  kind: "map.cellOverride";
  entries: readonly { cell: number; data: string | null }[];
}

export type FightPacket =
  | FightJoinPacket
  | FightPlacesPacket
  | FightPositionsPacket
  | FightPositionErrorPacket
  | FightReadyPacket
  | FightStartPacket
  | FightTurnListPacket
  | FightTurnStartPacket
  | FightTurnEndPacket
  | FightTurnReadyPacket
  | FightTurnStatsPacket
  | FightActionsStartPacket
  | FightActionsEndPacket
  | FightEffectPacket
  | FightChallengePacket
  | FightChallengeResultPacket
  | FightZonePacket
  | FightEndPacket
  | FightLeavePacket
  | FightClosedNoticePacket
  | MapCellOverridePacket;

/**
 * Entradas de la familia. Vacía en T1: T2 añade una por prefijo (`GJK`, `GP`, `GIC`, `GICe`,
 * `GR`, `GS`, `GTL`, `GTS`, `GTF`, `GTR`, `GTM`, `GAS`, `GAF`, `GIE`, `Gd`, `GdOK`, `GdKO`,
 * `GDZ`, `GE`, `GV`, `FC`, `GDC`).
 */
export const FIGHT_ENTRIES: readonly FamilyEntry<FightPacket>[] = [];
