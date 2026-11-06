/**
 * Estado y reducer del Kolizeum con fantasmas y la liga mensual (sprints 44 y 45). Paquetes
 * `YKZ|R`, `C`, `S`, `M`, `E`, `D`, `L`, `T`, `P` y `X` (`docs/pvp-fantasma.md`, «Protocolo»).
 *
 * El servidor manda `R`, `C`, `S` y `L` al entrar con un personaje y contesta a `YKZ|I`; `char.selected`
 * borra todo, igual que en las donaciones. Lo que el jugador ve como tostada (rival encontrado,
 * resultado, defensa de su fantasma, defensas de la ausencia, rechazos) se apunta en `notices`, una
 * lista corta con identificador creciente: la capa de la app enseña los que aún no ha mostrado.
 */

import type {
  GhostProfile,
  LeagueDefensePacket,
  LeagueDivision,
  LeagueMatchPacket,
  LeagueMissedDefense,
  LeagueProfilePacket,
  LeagueQueueStatus,
  LeagueRankingRow,
  LeagueRejectCode,
  LeagueResultPacket,
  LeagueScope,
  ServerPacket,
} from "@dc/protocol";

import type { SessionState } from "./types";

/** Cuántos avisos se conservan en `notices`. */
export const LEAGUE_NOTICES_MAX = 10;

/** Ataques puntuados al día por defecto (`league.attacks.per_day`) hasta que llegue `YKZ|R`. */
export const LEAGUE_DEFAULT_ATTACKS = 20;

/** Elo mínimo de cada división, por id (`docs/pvp-fantasma.md`, «Divisiones»). */
export const LEAGUE_DIVISION_MIN_RATING: readonly number[] = [
  0, 1100, 1250, 1400, 1550, 1700,
];

export interface LeagueScore {
  /** Id de temporada `AAAA-MM`. */
  season: string;
  rating: number;
  division: LeagueDivision;
  wins: number;
  losses: number;
  attacksToday: number;
  attacksMax: number;
  /** 0 si el personaje no tiene combates en la temporada. */
  position: number;
}

export interface LeagueGhostConfig {
  profile: GhostProfile;
  spells: readonly number[];
}

export interface LeagueQueue {
  status: LeagueQueueStatus;
  /** Segundos en la cola según el último `YKZ|S`. */
  seconds: number;
  /** `now` de la sesión al recibirlo: permite contar el tiempo entre dos paquetes. */
  receivedAt: number;
}

export type LeagueMatch = Omit<LeagueMatchPacket, "kind">;

export interface LeagueResult extends Omit<LeagueResultPacket, "kind"> {
  /** Resultados recibidos en la sesión. */
  count: number;
}

export type LeagueLiveDefense = Omit<LeagueDefensePacket, "kind">;

export interface LeagueRanking {
  scope: LeagueScope;
  filter: number | null;
  page: number;
  total: number;
  rows: readonly LeagueRankingRow[];
}

export interface LeagueRankingRequest {
  scope: LeagueScope;
  filter: number | null;
  page: number;
}

export type LeagueProfile = Omit<LeagueProfilePacket, "kind">;

export type LeagueNotice =
  | { id: number; kind: "match"; mode: "live" | "ghost"; name: string }
  | {
      id: number;
      kind: "result";
      mode: "live" | "ghost";
      won: boolean;
      change: number;
    }
  | {
      id: number;
      kind: "defense";
      attacker: string;
      /** Ganó mi fantasma. */
      won: boolean;
      change: number;
    }
  | {
      id: number;
      kind: "missed";
      count: number;
      /** Victorias y derrotas de mi fantasma mientras no estaba. */
      wins: number;
      losses: number;
      /** Suma de los cambios de Elo del fantasma. */
      change: number;
    }
  | { id: number; kind: "reject"; code: LeagueRejectCode };

export interface LeagueState {
  /** `YKZ|R`; `null` hasta recibirlo (y con la liga apagada). */
  readonly score: LeagueScore | null;
  /** `YKZ|C`. */
  readonly ghost: LeagueGhostConfig | null;
  /** `YKZ|S`; `idle` por defecto. */
  readonly queue: LeagueQueue;
  /** `YKZ|M` del combate en curso o recién empezado; se borra con el resultado. */
  readonly match: LeagueMatch | null;
  /** Último `YKZ|E`. */
  readonly result: LeagueResult | null;
  /** Defensas de mi fantasma no vistas, de `YKZ|L` (la más nueva primero). */
  readonly missedDefenses: readonly LeagueMissedDefense[];
  /** Defensas de mi fantasma mientras estoy conectado (`YKZ|D`), la más nueva primero. */
  readonly liveDefenses: readonly LeagueLiveDefense[];
  /** Última página de clasificación recibida. */
  readonly ranking: LeagueRanking | null;
  /** Página pedida y aún sin respuesta; `null` si no hay ninguna en vuelo. */
  readonly rankingRequest: LeagueRankingRequest | null;
  /** Último perfil recibido. */
  readonly profile: LeagueProfile | null;
  /** Id de personaje pedido y aún sin respuesta. */
  readonly profileRequest: number | null;
  /** Último `YKZ|X`; `count` permite repetir el aviso con el mismo código. */
  readonly lastReject: { code: LeagueRejectCode; count: number } | null;
  /** Avisos recientes para las tostadas. */
  readonly notices: readonly LeagueNotice[];
  /** Id del último aviso creado. */
  readonly lastNoticeId: number;
}

export function createLeagueState(): LeagueState {
  return {
    score: null,
    ghost: null,
    queue: { status: "idle", seconds: 0, receivedAt: 0 },
    match: null,
    result: null,
    missedDefenses: [],
    liveDefenses: [],
    ranking: null,
    rankingRequest: null,
    profile: null,
    profileRequest: null,
    lastReject: null,
    notices: [],
    lastNoticeId: 0,
  };
}

function withLeague(state: SessionState, league: LeagueState): SessionState {
  return { ...state, demonis: { ...state.demonis, league } };
}

type NoticeDraft = LeagueNotice extends infer N
  ? N extends { id: number }
    ? Omit<N, "id">
    : never
  : never;

function addNotice(league: LeagueState, draft: NoticeDraft): LeagueState {
  const id = league.lastNoticeId + 1;
  const notice = { ...draft, id } as LeagueNotice;
  return {
    ...league,
    notices: [...league.notices, notice].slice(-LEAGUE_NOTICES_MAX),
    lastNoticeId: id,
  };
}

/** Defensas de la lista `YKZ|L` resumidas en un solo aviso. */
function summarizeMissed(entries: readonly LeagueMissedDefense[]): NoticeDraft {
  let wins = 0;
  let change = 0;
  for (const e of entries) {
    if (e.won) wins++;
    change += e.change;
  }
  return {
    kind: "missed",
    count: entries.length,
    wins,
    losses: entries.length - wins,
    change,
  };
}

/** Reducer de `YKZ|*`. Se aplica después del reducer principal. */
export function reduceLeague(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  const current = state.demonis.league;
  switch (packet.kind) {
    case "char.selected":
      return withLeague(state, createLeagueState());
    case "league.score":
      return withLeague(state, {
        ...current,
        score: {
          season: packet.season,
          rating: packet.rating,
          division: packet.division,
          wins: packet.wins,
          losses: packet.losses,
          attacksToday: packet.attacksToday,
          attacksMax: packet.attacksMax,
          position: packet.position,
        },
      });
    case "league.ghostConfig":
      return withLeague(state, {
        ...current,
        ghost: { profile: packet.profile, spells: packet.spells },
      });
    case "league.queue":
      return withLeague(state, {
        ...current,
        queue: {
          status: packet.status,
          seconds: packet.seconds,
          receivedAt: now,
        },
        // Una búsqueda nueva olvida el rival y el resultado del combate anterior.
        match:
          packet.status !== "idle" && current.queue.status === "idle"
            ? null
            : current.match,
      });
    case "league.match": {
      const { kind: _kind, ...match } = packet;
      return withLeague(
        state,
        addNotice(
          { ...current, match },
          { kind: "match", mode: packet.mode, name: packet.name },
        ),
      );
    }
    case "league.result": {
      const { kind: _kind, ...result } = packet;
      return withLeague(
        state,
        addNotice(
          {
            ...current,
            result: { ...result, count: (current.result?.count ?? 0) + 1 },
            match: null,
          },
          {
            kind: "result",
            mode: packet.mode,
            won: packet.won,
            change: packet.change,
          },
        ),
      );
    }
    case "league.defense": {
      const { kind: _kind, ...defense } = packet;
      return withLeague(
        state,
        addNotice(
          {
            ...current,
            liveDefenses: [defense, ...current.liveDefenses].slice(0, 20),
          },
          {
            kind: "defense",
            attacker: packet.attacker,
            won: packet.won,
            change: packet.change,
          },
        ),
      );
    }
    case "league.defenses": {
      const next: LeagueState = {
        ...current,
        missedDefenses: packet.entries,
      };
      return withLeague(
        state,
        packet.entries.length === 0
          ? next
          : addNotice(next, summarizeMissed(packet.entries)),
      );
    }
    case "league.ranking": {
      const request = current.rankingRequest;
      const answers =
        request !== null &&
        request.scope === packet.scope &&
        request.filter === packet.filter &&
        request.page === packet.page;
      return withLeague(state, {
        ...current,
        ranking: {
          scope: packet.scope,
          filter: packet.filter,
          page: packet.page,
          total: packet.total,
          rows: packet.rows,
        },
        rankingRequest: answers ? null : request,
      });
    }
    case "league.profile": {
      const { kind: _kind, ...profile } = packet;
      return withLeague(state, {
        ...current,
        profile,
        profileRequest:
          current.profileRequest === packet.playerId
            ? null
            : current.profileRequest,
      });
    }
    case "league.reject":
      return withLeague(
        state,
        addNotice(
          {
            ...current,
            lastReject: {
              code: packet.code,
              count: (current.lastReject?.count ?? 0) + 1,
            },
            // `notfound` contesta a una página o a un perfil pedidos.
            rankingRequest:
              packet.code === "notfound" ? null : current.rankingRequest,
            profileRequest:
              packet.code === "notfound" ? null : current.profileRequest,
          },
          { kind: "reject", code: packet.code },
        ),
      );
    default:
      return state;
  }
}
