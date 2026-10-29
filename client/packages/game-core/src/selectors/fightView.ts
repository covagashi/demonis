/**
 * Selectores de presentación de la pelea (sprint 18, T2). Firmas y tipos congelados por T1
 * (`docs/fight-ui.md` §10). Puros: leen el estado de la sesión (inmediato, `docs/fight-ui.md` §6)
 * y nunca envían nada (V1). La línea de visión y el resto de comprobaciones del lanzamiento son
 * las del servidor (`selectSpellCast`, sprint 17).
 */

import { modernClassById } from "../data/modernClasses";
import type { LangData } from "../lang/types";
import {
  castDistance,
  cellToXY,
  effectivePoMax,
  enemiesAround,
  HASH,
  type SpellGradeData,
  spellCooldown,
  spellGrade,
  truncateAtTackle,
  zoneInfo,
} from "../rules";
import type { FightChallenge, FighterKind, FightTeam } from "../state/fight";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import {
  selectEnemyCells,
  selectFight,
  selectFightPath,
  selectIsMyTurn,
  selectPlayedFighter,
  selectPlayedId,
  selectReachable,
  selectSpellCast,
} from "./fight";
import { fighterGfx, fighterLevel, fighterName, spellName } from "./fightNames";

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
  /**
   * Ruta del retrato relativa a la base de assets, o `null` sin actor (la UI pinta las iniciales):
   * cabeza de la clase clásica (`artworks/mini`), retrato propio de Demonis de las clases modernas
   * o retrato del bestiario del monstruo.
   */
  portraitPath: string | null;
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

const NO_CELLS: readonly [readonly number[], readonly number[]] = [[], []];

export function selectPlacementView(state: SessionState): PlacementView {
  const fight = selectFight(state);
  if (fight === null) {
    return {
      myTeam: null,
      cells: NO_CELLS,
      free: [],
      ready: new Set(),
      endsAt: null,
      canReady: false,
      challenges: [],
    };
  }
  const occupied = new Set<number>();
  const ready = new Set<number>();
  for (const f of fight.fighters.values()) {
    if (f.dead) continue;
    occupied.add(f.cell);
    if (f.ready) ready.add(f.id);
  }
  const mine = fight.myTeam === null ? [] : fight.placementCells[fight.myTeam];
  return {
    myTeam: fight.myTeam,
    cells: fight.placementCells,
    free: mine.filter((cell) => !occupied.has(cell)),
    ready,
    endsAt: fight.placementEndsAt,
    canReady:
      fight.phase === "placement" &&
      !fight.spectator &&
      selectPlayedFighter(state) !== null,
    challenges: fight.challenges,
  };
}

function fighterPortraitPath(
  state: SessionState,
  id: number,
  kind: FighterKind,
): string | null {
  const gfx = fighterGfx(state, id);
  if (gfx === null) return null;
  const wire = state.actors.get(id)?.wire;
  if (wire?.type === "fighterPlayer") {
    const modern = modernClassById(wire.classId);
    return modern === undefined
      ? `artworks/mini/${gfx}.webp`
      : `demonis/images/personnage/portraits/portrait-${modern.original.toLowerCase()}.webp`;
  }
  return kind === "monster"
    ? `demonis/bestiary/portraits/${gfx}.webp`
    : `artworks/big/${gfx}.webp`;
}

export function selectTimeline(
  state: SessionState,
  lang: LangData,
): TimelineRow[] {
  const fight = selectFight(state);
  if (fight === null) return [];
  const playedId = selectPlayedId(state);
  const ownId = state.character?.id ?? null;
  const controllable = new Set(fight.summons?.controllable ?? []);
  const rows: TimelineRow[] = [];
  for (const id of fight.turnOrder) {
    const f = fight.fighters.get(id);
    if (f === undefined || f.dead) continue;
    rows.push({
      id,
      name: fighterName(state, lang, id),
      level: fighterLevel(state, lang, id),
      team: f.team,
      kind: f.kind,
      gfxId: fighterGfx(state, id),
      portraitPath: fighterPortraitPath(state, id, f.kind),
      // Un invisible no enseña la vida: la UI pinta «?».
      hp: f.hidden ? null : f.hp,
      hpMax: f.hidden ? null : (f.hpMax ?? f.hp),
      current: fight.turn?.actorId === id,
      hidden: f.hidden,
      isPlayed: id === playedId,
      controllable: id === ownId || controllable.has(id),
    });
  }
  return rows;
}

/** Ms que quedan del turno en curso (`turn.startedAt + durationMs - now`, mínimo 0); `null` sin turno. */
export function selectTurnRemainingMs(
  state: SessionState,
  now: number,
): number | null {
  const turn = selectFight(state)?.turn;
  const duration = selectTurnDurationMs(state);
  if (turn === null || turn === undefined || duration === null) return null;
  return Math.max(0, turn.startedAt + duration - now);
}

/** Tope de la duración de un turno que se pinta (`TurnTimeline`, `TurnControls`). */
const FIGHT_TURN_MAX_MS = 60000;

/**
 * Duración del turno en curso para la UI, acotada a `FIGHT_TURN_MAX_MS`: Demonis manda a veces
 * `GTS<id>|1662832157` (sprint 17, `docs/backlog.md`). Es el único sitio donde se acota; `null` sin
 * turno.
 */
export function selectTurnDurationMs(state: SessionState): number | null {
  const turn = selectFight(state)?.turn;
  if (turn === null || turn === undefined) return null;
  return Math.min(Math.max(0, turn.durationMs), FIGHT_TURN_MAX_MS);
}

/** Posición de cada hechizo en la barra (la más baja si estuviera repetido). */
function positionsOf(state: SessionState): Map<number, number> {
  const positions = new Map<number, number>();
  for (const [position, spellId] of state.spells.shortcuts) {
    const prev = positions.get(spellId);
    if (prev === undefined || position < prev) positions.set(spellId, position);
  }
  return positions;
}

export function selectSpellBar(
  state: SessionState,
  lang: LangData,
  _now: number,
): SpellBarEntry[] {
  const fight = selectFight(state);
  if (fight === null) return [];
  const me = selectPlayedFighter(state);
  const myTurn = selectIsMyTurn(state);
  const casts = me === null ? null : (fight.spellCasts.get(me.id) ?? null);
  const positions = positionsOf(state);
  const entries: SpellBarEntry[] = [];
  for (const spell of state.spells.byId.values()) {
    const grade = spellGrade(lang, spell.id, spell.level);
    const cooldownTurns =
      grade === null ? 0 : spellCooldown(casts, spell.id, grade.interval);
    // Mismo orden que `checkSpellCast`, pero sin mirar la celda.
    let availability: SpellAvailability = "ok";
    if (!myTurn) {
      availability = "notMyTurn";
    } else if (grade !== null && (me?.ap ?? 0) < grade.ap) {
      availability = "ap";
    } else if (
      grade !== null &&
      (grade.requiredStates.some((s) => !me?.states.has(s)) ||
        grade.forbiddenStates.some((s) => me?.states.has(s)))
    ) {
      availability = "state";
    } else if (cooldownTurns > 0) {
      availability = "cooldown";
    } else if (
      grade !== null &&
      grade.perTurn > 0 &&
      (casts?.perTurn.get(spell.id) ?? 0) >= grade.perTurn
    ) {
      availability = "perTurn";
    }
    entries.push({
      spellId: spell.id,
      level: spell.level,
      position: positions.get(spell.id) ?? null,
      name: spellName(lang, spell.id),
      iconRef: spell.id,
      availability,
      cooldownTurns,
    });
  }
  return entries.sort(
    (a, b) =>
      (a.position ?? Number.POSITIVE_INFINITY) -
        (b.position ?? Number.POSITIVE_INFINITY) || a.spellId - b.spellId,
  );
}

const EMPTY_PREVIEW: SpellPreview = {
  rangeCells: [],
  allowedCells: [],
  zoneCells: [],
  canCast: false,
  reason: null,
};

/**
 * Grado del arma: Demonis no manda datos de arma, así que se previsualiza el alcance 1 a 1 y una
 * sola celda de zona (pregunta abierta 3 del sprint 18; `docs/fight-ui.md` §2, modo `weapon`).
 */
const WEAPON_GRADE: SpellGradeData = {
  ap: 0,
  poMin: 1,
  poMax: 1,
  lineOnly: false,
  diagonal: false,
  needLos: false,
  freeCell: false,
  poModifiable: false,
  perTurn: 0,
  perTarget: 0,
  interval: 0,
  zones: [{ shape: "P", size: 0 }],
  requiredStates: [],
  forbiddenStates: [],
  minLevel: 0,
};

export function selectSpellPreview(
  state: SessionState,
  lang: LangData,
  spell: number | "weapon",
  hoverCell: number | null,
): SpellPreview {
  const me = selectPlayedFighter(state);
  const grid = selectMapGrid(state);
  if (me === null || grid === null) return EMPTY_PREVIEW;
  const grade =
    spell === "weapon"
      ? WEAPON_GRADE
      : spellGrade(lang, spell, state.spells.byId.get(spell)?.level ?? 0);
  if (grade === null) return EMPTY_PREVIEW;

  // Alcance: círculo (`C`) o líneas (`X`) con la PO efectiva; con PO máxima 63, todo el mapa.
  const poMax = effectivePoMax(
    grade.poMin,
    grade.poMax,
    grade.poModifiable,
    state.stats?.range ?? 0,
  );
  const everywhere = grade.poMax >= 63;
  const from = cellToXY(me.cell, grid.width);
  const rangeCells: number[] = [];
  for (let cell = 0; cell < grid.cellCount; cell++) {
    const p = cellToXY(cell, grid.width);
    // La dirección (línea, diagonal) vale también con PO 63: el servidor la exige siempre.
    const d = castDistance(grade, from, p);
    if (d === null || d < grade.poMin) continue;
    if (!everywhere && d > poMax) continue;
    rangeCells.push(cell);
  }

  // Comprobación de lanzamiento: la del servidor para hechizos; para el arma, turno y distancia 1.
  const check = (
    cell: number,
  ): { ok: true } | { ok: false; reason: string } => {
    if (spell !== "weapon") return selectSpellCast(state, lang, spell, cell);
    if (!selectIsMyTurn(state)) return { ok: false, reason: "notMyTurn" };
    return rangeCells.includes(cell)
      ? { ok: true }
      : { ok: false, reason: "range" };
  };
  const allowedCells = rangeCells.filter((cell) => check(cell).ok);
  if (hoverCell === null) {
    return {
      rangeCells,
      allowedCells,
      zoneCells: [],
      canCast: false,
      reason: null,
    };
  }
  const cast = check(hoverCell);
  if (!cast.ok) {
    return {
      rangeCells,
      allowedCells,
      zoneCells: [],
      canCast: false,
      reason: cast.reason,
    };
  }
  // Zona de efecto bajo el puntero: cada zona del grado salvo `tamaño >= 63` con forma distinta de `L`.
  const zone = new Set<number>();
  for (const z of grade.zones) {
    if (z.size >= 63 && z.shape !== "L") continue;
    const info = zoneInfo(
      `${z.shape}${HASH.charAt(z.size)}`,
      hoverCell,
      me.cell,
      grid.width,
      grid.height,
      grid.cellCount,
    );
    for (const cell of info.cells) zone.add(cell);
  }
  return {
    rangeCells,
    allowedCells,
    zoneCells: [...zone],
    canCast: true,
    reason: null,
  };
}

export function selectMovePreview(
  state: SessionState,
  hoverCell: number | null,
): MovePreview {
  const me = selectPlayedFighter(state);
  const grid = selectMapGrid(state);
  const reach = selectReachable(state);
  if (me === null || grid === null) {
    return { reach, path: null, tackleRisk: false, stopsAt: null };
  }
  // Riesgo de placaje: el servidor solo corta con 1 a 3 enemigos alrededor (`rules/tackle.ts`).
  const enemies = selectEnemyCells(state);
  const around = enemiesAround(me.cell, grid.width, grid.cellCount, enemies);
  const tackleRisk = around >= 1 && around <= 3;
  const path =
    hoverCell !== null && reach.has(hoverCell)
      ? selectFightPath(state, hoverCell)
      : null;
  if (path === null) return { reach, path: null, tackleRisk, stopsAt: null };
  // Dónde cortaría el servidor: la primera celda del camino con 1 a 3 enemigos alrededor.
  const cells = [me.cell, ...path];
  const cut = truncateAtTackle(cells, grid, enemies);
  return {
    reach,
    path,
    tackleRisk,
    stopsAt: cut.length < cells.length ? (cut[cut.length - 1] ?? null) : null,
  };
}
