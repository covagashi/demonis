/**
 * Selectores del Kolizeum con fantasmas y la liga (sprints 44 y 45). Puros y sin DOM. Reglas de
 * `docs/pvp-fantasma.md`: la cola busca en vivo y a los 30 s pasa a un fantasma.
 */

import type { LeagueQueueStatus } from "@dc/protocol";

import { modernClassById } from "../data/modernClasses";
import type { LangData } from "../lang/types";
import {
  LEAGUE_DEFAULT_ATTACKS,
  LEAGUE_DIVISION_MIN_RATING,
  type LeagueGhostConfig,
  type LeagueMatch,
  type LeagueProfile,
  type LeagueRanking,
  type LeagueResult,
  type LeagueScore,
} from "../state/league";
import type { SessionState } from "../state/types";

/** Segundos en la cola en vivo antes de que el servidor busque un fantasma. */
export const LEAGUE_GHOST_WAIT_SECONDS = 30;

/** Defensa de mi fantasma, de esta sesión (`at` es `null`) o de una ausencia (`YKZ|L`). */
export interface LeagueDefenseRow {
  attacker: string;
  classId: number;
  level: number;
  /** Ganó mi fantasma. */
  won: boolean;
  change: number;
  /** Segundos Unix; `null` si fue durante esta sesión. */
  at: number | null;
}

export interface LeagueView {
  /** El servidor ya mandó `YKZ|R`: la liga está encendida. */
  enabled: boolean;
  score: LeagueScore | null;
  /** Ataques que quedan hoy. */
  attacksLeft: number;
  /** Elo de la división siguiente; `null` en Leyenda o sin puntuación. */
  nextDivisionRating: number | null;
  ghost: LeagueGhostConfig | null;
  /** Ids de los hechizos del personaje, de menor a mayor. */
  ownSpells: readonly number[];
  queue: {
    status: LeagueQueueStatus;
    /** Segundos en la cola contando desde el último `YKZ|S`. */
    seconds: number;
    /** Quedan segundos para que el servidor busque un fantasma (solo en `live`). */
    secondsToGhost: number | null;
  };
  match: LeagueMatch | null;
  result: LeagueResult | null;
  defenses: readonly LeagueDefenseRow[];
  ranking: LeagueRanking | null;
  /** Hay una página pedida sin contestar. */
  rankingLoading: boolean;
  profile: LeagueProfile | null;
  profileLoading: boolean;
  /** En combate: no se puede entrar en la cola. */
  inFight: boolean;
}

export function selectLeague(state: SessionState, now: number): LeagueView {
  const l = state.demonis.league;
  const score = l.score;
  const inQueue = l.queue.status !== "idle";
  const seconds = inQueue
    ? l.queue.seconds +
      Math.max(0, Math.floor((now - l.queue.receivedAt) / 1000))
    : 0;
  const defenses: LeagueDefenseRow[] = [
    ...l.liveDefenses.map((d) => ({
      attacker: d.attacker,
      classId: d.classId,
      level: d.level,
      won: d.won,
      change: d.change,
      at: null,
    })),
    ...l.missedDefenses.map((d) => ({
      attacker: d.attacker,
      classId: d.classId,
      level: d.level,
      won: d.won,
      change: d.change,
      at: d.at,
    })),
  ];
  const next =
    score === null ? undefined : LEAGUE_DIVISION_MIN_RATING[score.division + 1];
  return {
    enabled: score !== null,
    score,
    attacksLeft:
      score === null
        ? LEAGUE_DEFAULT_ATTACKS
        : Math.max(0, score.attacksMax - score.attacksToday),
    nextDivisionRating: next ?? null,
    ghost: l.ghost,
    ownSpells: [...state.spells.byId.keys()].sort((a, b) => a - b),
    queue: {
      status: l.queue.status,
      seconds,
      secondsToGhost:
        l.queue.status === "live"
          ? Math.max(0, LEAGUE_GHOST_WAIT_SECONDS - seconds)
          : null,
    },
    match: l.match,
    result: l.result,
    defenses,
    ranking: l.ranking,
    rankingLoading: l.rankingRequest !== null,
    profile: l.profile,
    profileLoading: l.profileRequest !== null,
    inFight: state.fight !== null,
  };
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** Nombre de una clase del lang (`classes.G[id].sn`); `""` si no está. */
export function leagueClassName(classId: number, lang: LangData): string {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  const name = rec(rec(rec(lang.classes)?.G)?.[String(classId)])?.sn;
  return typeof name === "string" ? name : "";
}
