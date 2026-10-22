/**
 * Constantes de pintado de la pelea (sprint 18, T1; `docs/fight-ui.md` §3). Colores y alfas del
 * cliente Flash (VERIFICADO-CLIENTE `dofus/Constants.as:117-192`, `ank/battlefield/mc/Zone.as:6`,
 * `ank/battlefield/SelectionHandler.as:60-100`). Las usan la entrada de la app (T5), que construye
 * los `CellHighlight`, y el render de pelea (T4).
 */

import type { HighlightLayer } from "../types";

/** Claves de `CellHighlight` (`docs/fight-ui.md` §3). */
export const HIGHLIGHT_KEYS = Object.freeze({
  placementTeam0: "placement.team0",
  placementTeam1: "placement.team1",
  moveReach: "move.reach",
  movePath: "move.path",
  spellRange: "spell.range",
  spellAllowed: "spell.allowed",
  spellZone: "spell.zone",
} as const);

export type HighlightKey = (typeof HIGHLIGHT_KEYS)[keyof typeof HIGHLIGHT_KEYS];

/** Capa, color y alfa de cada clave. */
export interface HighlightStyle {
  layer: HighlightLayer;
  color: number;
  alpha: number;
}

/** `TEAMS_COLOR`: equipo 0 rojo, equipo 1 azul. Solo para el espectador (sin equipo propio). */
export const TEAM_COLORS = [0xff0000, 0x0000ff] as const;

/**
 * Colores por relación con el equipo propio (maqueta v10 aprobada, que manda sobre el Flash; revisión
 * final del sprint 18): casillas y círculos propios azules, rivales rojos.
 */
export const OWN_TEAM_COLOR = 0x0000ff;
export const RIVAL_TEAM_COLOR = 0xff0000;

/**
 * Color del equipo `team` visto por quien juega en `own` (`WorldFightModel.playedTeam` o
 * `selectPlayedTeam`): propio azul y rival rojo; sin equipo (espectador), por índice como el Flash.
 */
export function teamColor(team: 0 | 1, own: 0 | 1 | null): number {
  if (own === null) return TEAM_COLORS[team];
  return team === own ? OWN_TEAM_COLOR : RIVAL_TEAM_COLOR;
}

/** Alfa de `Zone.ALPHA` del Flash. */
const ZONE_ALPHA = 0.3;

export const HIGHLIGHT_STYLES: Readonly<Record<HighlightKey, HighlightStyle>> =
  Object.freeze({
    "placement.team0": { layer: "select", color: 0xff0000, alpha: 1 },
    "placement.team1": { layer: "select", color: 0x0000ff, alpha: 1 },
    "move.reach": { layer: "zone", color: 0x009900, alpha: ZONE_ALPHA },
    "move.path": { layer: "select", color: 0xff6600, alpha: 1 },
    "spell.range": { layer: "zone", color: 0x246696, alpha: ZONE_ALPHA },
    "spell.allowed": { layer: "select", color: 0x0066cc, alpha: 0.5 },
    "spell.zone": { layer: "pointer", color: 0xff6600, alpha: 0.6 },
  });

/** Tiempos del secuenciador (`docs/fight-ui.md` §5; `dofus/Constants.as`). */
export const FX_TIMINGS = Object.freeze({
  /** `VISUAL_EFFECT_MAX_TIMER`: un `spell` bloquea como mucho esto si no llega su `end`. */
  spellMaxMs: 20000,
  /** Bloqueo de un `spell` o `visual` sin asset (efecto genérico). */
  missingAssetMs: 600,
  /** Duración de cada número flotante; la cola es por actor. */
  pointsMs: 800,
  /** Comandos en cola por encima de los cuales se aplica solo el estado final. */
  overflow: 40,
  /** `CRITICAL_HIT_DURATION`. */
  criticalMs: 5000,
} as const);

/** Estilo de las casillas de colocación del equipo `team` (`placement.team0`/`team1`) vistas desde `own`. */
export function placementStyle(team: 0 | 1, own: 0 | 1 | null): HighlightStyle {
  const base =
    HIGHLIGHT_STYLES[team === 0 ? "placement.team0" : "placement.team1"];
  return { ...base, color: teamColor(team, own) };
}
