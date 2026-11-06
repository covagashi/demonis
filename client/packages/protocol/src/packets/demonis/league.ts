import type { FamilyEntry } from "../../entry";
import { fail, int, matchOrFail } from "../../fields";

/**
 * Kolizeum con fantasmas y liga mensual de Pippop (sprints 44 y 45). Paquetes propios de Pippop,
 * con el prefijo `YKZ|` (los `Y...` sin `K` son de Demonis). No hay Java de Demonis que citar: la
 * fuente es `docs/pvp-fantasma.md`, sección «Protocolo» (el servidor vive en
 * `server/game/src/feature/league/`). Campos separados por `|`; listas con `~` entre elementos y
 * `;` entre campos. Cada tipo de paquete es una entrada del registro con su prefijo completo
 * (`YKZ|R`, `YKZ|C`...), así que el registro los despacha sin ambigüedad.
 */

/** Perfil de IA del fantasma: `a` agresivo, `d` defensivo, `r` a distancia. */
export type GhostProfile = "a" | "d" | "r";

/** Cómo se encontró al rival: `live` (otro jugador) o `ghost` (fantasma). */
export type LeagueMode = "live" | "ghost";

/** Estado de la cola: `idle`, `live` (buscando en vivo) o `ghost` (buscando fantasma). */
export type LeagueQueueStatus = "idle" | "live" | "ghost";

/** Ámbito de la clasificación: `g` general, `d` por división, `c` por clase. */
export type LeagueScope = "g" | "d" | "c";

/** Códigos de `YKZ|X`. */
export type LeagueRejectCode =
  | "disabled"
  | "level"
  | "limit"
  | "fight"
  | "busy"
  | "queued"
  | "none"
  | "notfound";

/** Id de división, de 0 (Bronce) a 5 (Leyenda). */
export type LeagueDivision = 0 | 1 | 2 | 3 | 4 | 5;

/** `YKZ|R`: mi puntuación en la temporada. `position` es 0 si no tiene combates. */
export interface LeagueScorePacket {
  kind: "league.score";
  /** Id de temporada `AAAA-MM`. */
  season: string;
  rating: number;
  division: LeagueDivision;
  wins: number;
  losses: number;
  attacksToday: number;
  attacksMax: number;
  position: number;
}

/** `YKZ|C`: configuración actual del fantasma. */
export interface LeagueGhostConfigPacket {
  kind: "league.ghostConfig";
  profile: GhostProfile;
  /** Hasta 3 ids de hechizo prioritarios, en orden. */
  spells: number[];
}

/** `YKZ|S`: estado de la cola y segundos en ella. */
export interface LeagueQueuePacket {
  kind: "league.queue";
  status: LeagueQueueStatus;
  seconds: number;
}

/** `YKZ|M`: rival encontrado; llega antes del `GJK` del combate. */
export interface LeagueMatchPacket {
  kind: "league.match";
  mode: LeagueMode;
  opponentId: number;
  name: string;
  classId: number;
  level: number;
  rating: number;
  division: LeagueDivision;
}

/** `YKZ|E`: resultado para el atacante o el jugador en vivo; `change` lleva el signo. */
export interface LeagueResultPacket {
  kind: "league.result";
  mode: LeagueMode;
  won: boolean;
  change: number;
  rating: number;
  division: LeagueDivision;
}

/** `YKZ|D`: una defensa de mi fantasma recién acabada; `won` es del fantasma. */
export interface LeagueDefensePacket {
  kind: "league.defense";
  attacker: string;
  classId: number;
  level: number;
  won: boolean;
  change: number;
  rating: number;
  division: LeagueDivision;
}

/** Defensa de mi fantasma de la lista `YKZ|L`. */
export interface LeagueMissedDefense {
  /** Segundos desde la época Unix. */
  at: number;
  attacker: string;
  classId: number;
  level: number;
  won: boolean;
  change: number;
}

/** `YKZ|L`: defensas no vistas, de la más nueva a la más vieja; vacío si no hay. */
export interface LeagueDefensesPacket {
  kind: "league.defenses";
  entries: LeagueMissedDefense[];
}

export interface LeagueRankingRow {
  position: number;
  playerId: number;
  name: string;
  classId: number;
  level: number;
  rating: number;
  division: LeagueDivision;
  wins: number;
  losses: number;
}

/** `YKZ|T`: una página de la clasificación. `filter` es `null` en el ámbito general. */
export interface LeagueRankingPacket {
  kind: "league.ranking";
  scope: LeagueScope;
  filter: number | null;
  page: number;
  total: number;
  rows: LeagueRankingRow[];
}

export interface LeagueHistoryEntry {
  /** Id de temporada `AAAA-MM`. */
  season: string;
  division: LeagueDivision;
  position: number;
}

/** `YKZ|P`: perfil de un personaje; el histórico va de la temporada más reciente a la más vieja. */
export interface LeagueProfilePacket {
  kind: "league.profile";
  playerId: number;
  name: string;
  classId: number;
  level: number;
  rating: number;
  division: LeagueDivision;
  wins: number;
  losses: number;
  history: LeagueHistoryEntry[];
}

/** `YKZ|X`: rechazo o aviso. */
export interface LeagueRejectPacket {
  kind: "league.reject";
  code: LeagueRejectCode;
}

export type LeaguePacket =
  | LeagueScorePacket
  | LeagueGhostConfigPacket
  | LeagueQueuePacket
  | LeagueMatchPacket
  | LeagueResultPacket
  | LeagueDefensePacket
  | LeagueDefensesPacket
  | LeagueRankingPacket
  | LeagueProfilePacket
  | LeagueRejectPacket;

const SOURCE = "docs/pvp-fantasma.md (Protocolo); feature/league/";
const SEASON_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const SIGNED_RE = /^[+-]\d+$/;
const PROFILES: readonly string[] = ["a", "d", "r"];
const MODES: readonly string[] = ["live", "ghost"];
const STATUSES: readonly string[] = ["idle", "live", "ghost"];
const SCOPES: readonly string[] = ["g", "d", "c"];
const REJECTS: readonly string[] = [
  "disabled",
  "level",
  "limit",
  "fight",
  "busy",
  "queued",
  "none",
  "notfound",
];

/**
 * Campos de la línea tras `YKZ|<letra>`: cada uno va precedido de `|`. Exige entre `min` y `max`
 * campos (`YKZ|L|` con el cuerpo vacío cuenta como un campo vacío).
 */
function fields(line: string, tag: string, min: number, max = min): string[] {
  const head = `YKZ|${tag}`;
  if (!line.startsWith(head)) fail(`${head}: la linea no empieza por ${head}`);
  const body = line.slice(head.length);
  if (body !== "" && !body.startsWith("|")) fail(`${head}: se esperaba |`);
  const parts = body === "" ? [] : body.slice(1).split("|");
  if (parts.length < min || parts.length > max) {
    fail(`${head}: se esperaban ${min} campos, llegaron ${parts.length}`);
  }
  return parts;
}

const cell = (parts: readonly string[], i: number): string => parts[i] ?? "";

function choice<T extends string>(
  text: string,
  allowed: readonly string[],
  what: string,
): T {
  if (!allowed.includes(text)) {
    fail(`${what}: valor no valido ${JSON.stringify(text)}`);
  }
  return text as T;
}

function season(text: string, what: string): string {
  matchOrFail(SEASON_RE, text, what);
  return text;
}

function nonNegative(text: string, what: string): number {
  const n = int(text, what);
  if (n < 0) fail(`${what}: negativo ${n}`);
  return n;
}

function division(text: string, what: string): LeagueDivision {
  const n = nonNegative(text, what);
  if (n > 5) fail(`${what}: division fuera de rango ${n}`);
  return n as LeagueDivision;
}

/** Entero con signo explícito obligatorio: `+12`, `-9`, `+0`. */
function signed(text: string, what: string): number {
  matchOrFail(SIGNED_RE, text, what);
  return Number(text);
}

function bit(text: string, what: string): boolean {
  if (text === "1") return true;
  if (text === "0") return false;
  return fail(`${what}: se esperaba 0 o 1`);
}

function name(text: string, what: string): string {
  if (text === "") fail(`${what}: vacio`);
  return text;
}

function spellIds(text: string, what: string): number[] {
  if (text === "") return [];
  const ids = text.split(",").map((s) => nonNegative(s, what));
  if (ids.length > 3) fail(`${what}: como mucho 3 hechizos`);
  return ids;
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|R)
function parseScore(line: string): LeagueScorePacket {
  const p = fields(line, "R", 8);
  return {
    kind: "league.score",
    season: season(cell(p, 0), "YKZ|R.season"),
    rating: nonNegative(cell(p, 1), "YKZ|R.rating"),
    division: division(cell(p, 2), "YKZ|R.division"),
    wins: nonNegative(cell(p, 3), "YKZ|R.wins"),
    losses: nonNegative(cell(p, 4), "YKZ|R.losses"),
    attacksToday: nonNegative(cell(p, 5), "YKZ|R.attacksToday"),
    attacksMax: nonNegative(cell(p, 6), "YKZ|R.attacksMax"),
    position: nonNegative(cell(p, 7), "YKZ|R.position"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|C)
function parseGhostConfig(line: string): LeagueGhostConfigPacket {
  const p = fields(line, "C", 2);
  return {
    kind: "league.ghostConfig",
    profile: choice<GhostProfile>(cell(p, 0), PROFILES, "YKZ|C.profile"),
    spells: spellIds(cell(p, 1), "YKZ|C.spells"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|S)
function parseQueue(line: string): LeagueQueuePacket {
  const p = fields(line, "S", 2);
  return {
    kind: "league.queue",
    status: choice<LeagueQueueStatus>(cell(p, 0), STATUSES, "YKZ|S.status"),
    seconds: nonNegative(cell(p, 1), "YKZ|S.seconds"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|M)
function parseMatch(line: string): LeagueMatchPacket {
  const p = fields(line, "M", 7);
  return {
    kind: "league.match",
    mode: choice<LeagueMode>(cell(p, 0), MODES, "YKZ|M.mode"),
    opponentId: int(cell(p, 1), "YKZ|M.opponentId"),
    name: name(cell(p, 2), "YKZ|M.name"),
    classId: nonNegative(cell(p, 3), "YKZ|M.classId"),
    level: nonNegative(cell(p, 4), "YKZ|M.level"),
    rating: nonNegative(cell(p, 5), "YKZ|M.rating"),
    division: division(cell(p, 6), "YKZ|M.division"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|E)
function parseResult(line: string): LeagueResultPacket {
  const p = fields(line, "E", 5);
  return {
    kind: "league.result",
    mode: choice<LeagueMode>(cell(p, 0), MODES, "YKZ|E.mode"),
    won: bit(cell(p, 1), "YKZ|E.won"),
    change: signed(cell(p, 2), "YKZ|E.change"),
    rating: nonNegative(cell(p, 3), "YKZ|E.rating"),
    division: division(cell(p, 4), "YKZ|E.division"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|D)
function parseDefense(line: string): LeagueDefensePacket {
  const p = fields(line, "D", 7);
  return {
    kind: "league.defense",
    attacker: name(cell(p, 0), "YKZ|D.attacker"),
    classId: nonNegative(cell(p, 1), "YKZ|D.classId"),
    level: nonNegative(cell(p, 2), "YKZ|D.level"),
    won: bit(cell(p, 3), "YKZ|D.won"),
    change: signed(cell(p, 4), "YKZ|D.change"),
    rating: nonNegative(cell(p, 5), "YKZ|D.rating"),
    division: division(cell(p, 6), "YKZ|D.division"),
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|L): sin defensas vale `YKZ|L|` (o `YKZ|L`).
function parseDefenses(line: string): LeagueDefensesPacket {
  const p = fields(line, "L", 0, 1);
  const entries: LeagueMissedDefense[] = [];
  for (const chunk of cell(p, 0).split("~")) {
    if (chunk === "") continue;
    const f = chunk.split(";");
    if (f.length !== 6) {
      fail(`YKZ|L: se esperaban 6 campos por defensa, llegaron ${f.length}`);
    }
    entries.push({
      at: nonNegative(cell(f, 0), "YKZ|L.at"),
      attacker: name(cell(f, 1), "YKZ|L.attacker"),
      classId: nonNegative(cell(f, 2), "YKZ|L.classId"),
      level: nonNegative(cell(f, 3), "YKZ|L.level"),
      won: bit(cell(f, 4), "YKZ|L.won"),
      change: signed(cell(f, 5), "YKZ|L.change"),
    });
  }
  return { kind: "league.defenses", entries };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|T servidor a cliente)
function parseRanking(line: string): LeagueRankingPacket {
  const p = fields(line, "T", 5);
  const scope = choice<LeagueScope>(cell(p, 0), SCOPES, "YKZ|T.scope");
  const filterText = cell(p, 1);
  if ((scope === "g") !== (filterText === "")) {
    fail("YKZ|T: filtro vacio solo en el ambito general");
  }
  const rows: LeagueRankingRow[] = [];
  for (const chunk of cell(p, 4).split("~")) {
    if (chunk === "") continue;
    const f = chunk.split(";");
    if (f.length !== 9) {
      fail(`YKZ|T: se esperaban 9 campos por fila, llegaron ${f.length}`);
    }
    rows.push({
      position: nonNegative(cell(f, 0), "YKZ|T.position"),
      playerId: nonNegative(cell(f, 1), "YKZ|T.playerId"),
      name: name(cell(f, 2), "YKZ|T.name"),
      classId: nonNegative(cell(f, 3), "YKZ|T.classId"),
      level: nonNegative(cell(f, 4), "YKZ|T.level"),
      rating: nonNegative(cell(f, 5), "YKZ|T.rating"),
      division: division(cell(f, 6), "YKZ|T.division"),
      wins: nonNegative(cell(f, 7), "YKZ|T.wins"),
      losses: nonNegative(cell(f, 8), "YKZ|T.losses"),
    });
  }
  return {
    kind: "league.ranking",
    scope,
    filter: filterText === "" ? null : nonNegative(filterText, "YKZ|T.filter"),
    page: nonNegative(cell(p, 2), "YKZ|T.page"),
    total: nonNegative(cell(p, 3), "YKZ|T.total"),
    rows,
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|P servidor a cliente)
function parseProfile(line: string): LeagueProfilePacket {
  const p = fields(line, "P", 9);
  const history: LeagueHistoryEntry[] = [];
  for (const chunk of cell(p, 8).split("~")) {
    if (chunk === "") continue;
    const f = chunk.split(";");
    if (f.length !== 3) {
      fail(`YKZ|P: se esperaban 3 campos por temporada, llegaron ${f.length}`);
    }
    history.push({
      season: season(cell(f, 0), "YKZ|P.season"),
      division: division(cell(f, 1), "YKZ|P.division"),
      position: nonNegative(cell(f, 2), "YKZ|P.position"),
    });
  }
  return {
    kind: "league.profile",
    playerId: nonNegative(cell(p, 0), "YKZ|P.playerId"),
    name: name(cell(p, 1), "YKZ|P.name"),
    classId: nonNegative(cell(p, 2), "YKZ|P.classId"),
    level: nonNegative(cell(p, 3), "YKZ|P.level"),
    rating: nonNegative(cell(p, 4), "YKZ|P.rating"),
    division: division(cell(p, 5), "YKZ|P.division"),
    wins: nonNegative(cell(p, 6), "YKZ|P.wins"),
    losses: nonNegative(cell(p, 7), "YKZ|P.losses"),
    history,
  };
}

// docs/pvp-fantasma.md, «Protocolo» (YKZ|X)
function parseReject(line: string): LeagueRejectPacket {
  const p = fields(line, "X", 1);
  return {
    kind: "league.reject",
    code: choice<LeagueRejectCode>(cell(p, 0), REJECTS, "YKZ|X.code"),
  };
}

/** Entradas de la familia. */
export const LEAGUE_ENTRIES: readonly FamilyEntry<LeaguePacket>[] = [
  { prefix: "YKZ|R", kind: "league.score", source: SOURCE, parse: parseScore },
  {
    prefix: "YKZ|C",
    kind: "league.ghostConfig",
    source: SOURCE,
    parse: parseGhostConfig,
  },
  { prefix: "YKZ|S", kind: "league.queue", source: SOURCE, parse: parseQueue },
  { prefix: "YKZ|M", kind: "league.match", source: SOURCE, parse: parseMatch },
  {
    prefix: "YKZ|E",
    kind: "league.result",
    source: SOURCE,
    parse: parseResult,
  },
  {
    prefix: "YKZ|D",
    kind: "league.defense",
    source: SOURCE,
    parse: parseDefense,
  },
  {
    prefix: "YKZ|L",
    kind: "league.defenses",
    source: SOURCE,
    parse: parseDefenses,
  },
  {
    prefix: "YKZ|T",
    kind: "league.ranking",
    source: SOURCE,
    parse: parseRanking,
  },
  {
    prefix: "YKZ|P",
    kind: "league.profile",
    source: SOURCE,
    parse: parseProfile,
  },
  {
    prefix: "YKZ|X",
    kind: "league.reject",
    source: SOURCE,
    parse: parseReject,
  },
];
