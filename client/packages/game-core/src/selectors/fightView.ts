/**
 * Selectores de presentación de la pelea (sprint 18, T2). Firmas y tipos congelados por T1
 * (`docs/fight-ui.md` §10); los cuerpos los escribe T2 con sus tests. Puros: leen el estado de la
 * sesión (inmediato, `docs/fight-ui.md` §6) y nunca envían nada (V1).
 */

import type { LangData } from "../lang/types";
import type { FightChallenge, FighterKind, FightTeam } from "../state/fight";
import type { SessionState } from "../state/types";

const T2 = "sprint 18 T2: sin implementar";

/** Colocación (`selectPlacementView`). */
export interface PlacementView {
  myTeam: FightTeam | null;
  /** `FightState.placementCells`: `[equipo 0, equipo 1]`. */
  cells: readonly [readonly number[], readonly number[]];
  /** Celdas de mi equipo sin luchador vivo. */
  free: readonly number[];
  ready: ReadonlySet<number>;
  /** `FightState.placementEndsAt` (`null` en duelo o sin cuenta atrás). */
  endsAt: number | null;
  /** El jugado puede pulsar «Listo» (colocación, no espectador, con luchador). */
  canReady: boolean;
  challenges: readonly FightChallenge[];
}

/** Fila de la línea de turnos (`selectTimeline`), en orden de `turnOrder` y sin muertos. */
export interface TimelineRow {
  id: number;
  /** Nombre del personaje, del lang `monsters` (`M[plantilla].n`) o del recaudador. */
  name: string;
  level: number;
  team: FightTeam;
  kind: FighterKind;
  /** Gfx del actor (retrato de clase o de monstruo); `null` si no hay actor. */
  gfxId: number | null;
  hp: number | null;
  hpMax: number | null;
  /** Es el actor de `FightState.turn`. */
  current: boolean;
  /** Invisible para este cliente: la UI pinta «?» y no enseña la vida. */
  hidden: boolean;
  /** Es `selectPlayedId`. */
  isPlayed: boolean;
  /** Invocación controlable (`XC`) o el propio. */
  controllable: boolean;
}

/** Motivo por el que un hueco de la barra no se puede usar (`"ok"` = se puede). */
export type SpellAvailability =
  | "ok"
  | "ap"
  | "cooldown"
  | "perTurn"
  | "state"
  | "notMyTurn";

/** Hechizo de la entidad jugada en la barra de pelea (`selectSpellBar`). */
export interface SpellBarEntry {
  spellId: number;
  level: number;
  /** Posición en la barra (`SpellsState.shortcuts`); `null` si no está en la barra. */
  position: number | null;
  name: string;
  /** Id del icono del hechizo (la app lo traduce a URL, como `QuickBarSpellInfo.icon`). */
  iconRef: number;
  availability: SpellAvailability;
  /** Turnos de enfriamiento restantes (0 si no hay). */
  cooldownTurns: number;
}

/** Previsualización de un hechizo o del arma (`selectSpellPreview`). */
export interface SpellPreview {
  rangeCells: readonly number[];
  allowedCells: readonly number[];
  /** Vacía si no se puede lanzar en `hoverCell`. */
  zoneCells: readonly number[];
  canCast: boolean;
  /** Motivo de `checkSpellCast` si no se puede; `null` si se puede o no hay celda. */
  reason: string | null;
}

/** Previsualización del movimiento (`selectMovePreview`). */
export interface MovePreview {
  /** Celda alcanzable → pasos. */
  reach: ReadonlyMap<number, number>;
  path: readonly number[] | null;
  /** Hay enemigos alrededor de la celda de salida. */
  tackleRisk: boolean;
  /** Celda donde cortaría el servidor por placaje; `null` si no corta. */
  stopsAt: number | null;
}

export function selectPlacementView(_state: SessionState): PlacementView {
  throw new Error(T2);
}

export function selectTimeline(
  _state: SessionState,
  _lang: LangData,
): TimelineRow[] {
  throw new Error(T2);
}

/** Ms que quedan del turno en curso (`turn.startedAt + durationMs - now`, mínimo 0); `null` sin turno. */
export function selectTurnRemainingMs(
  _state: SessionState,
  _now: number,
): number | null {
  throw new Error(T2);
}

export function selectSpellBar(
  _state: SessionState,
  _lang: LangData,
  _now: number,
): SpellBarEntry[] {
  throw new Error(T2);
}

export function selectSpellPreview(
  _state: SessionState,
  _lang: LangData,
  _spell: number | "weapon",
  _hoverCell: number | null,
): SpellPreview {
  throw new Error(T2);
}

export function selectMovePreview(
  _state: SessionState,
  _hoverCell: number | null,
): MovePreview {
  throw new Error(T2);
}
