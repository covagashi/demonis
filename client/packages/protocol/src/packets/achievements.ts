import type { FamilyEntry } from "../entry";
import { fail, int } from "../fields";
import { decodeJavaUrl } from "../util/javaUrl";

/**
 * Familia `demonis` de logros (sprint 27 T3): paquetes `ZHA|N`, `ZHA|L2`, `ZHA|D`, `ZHA|R` y
 * `ZHA|P`. Fuente: `feature/achievements/AchievementRuntime.java:177-242` (relativa a
 * `02-game/src/`). Todos los textos van con `enc(s) = URLEncoder.encode(s, UTF-8)` y `+` a `%20`
 * (`:182`). El servidor Kotlin codifica además el `~` del bloque de categorías (`%7E`) y los saltos
 * (`%0A`): se decodifica el bloque entero y después se trocea por `\n` y `~`. Los campos vacíos
 * finales se conservan (`split` de JS no los pierde).
 */

/** Estado de un logro (`AchievementEngine.java:9`): 0 no empezado, 1 en curso, 2 terminado, 3 reclamado. */
export type AchievementState = 0 | 1 | 2 | 3;

export interface AchievementCategory {
  name: string;
  done: number;
  total: number;
  points: number;
}

export interface AchievementEntry {
  id: number;
  name: string;
  state: AchievementState;
  /** Objetivos cumplidos. */
  done: number;
  /** Objetivos totales. */
  total: number;
  level: number;
  points: number;
  sourceId: number;
  description: string;
  percent: number;
}

export interface AchievementObjective {
  label: string;
  value: number;
  count: number;
}

export interface AchievementRewardEntry {
  id: number;
  name: string;
  reward: string;
}

export interface AchievementPinnedEntry {
  id: number;
  name: string;
  state: AchievementState;
  lines: AchievementObjective[];
}

/** `ZHA|N|<charId>|<nº reclamables>` (`AchievementRuntime.java:177-179`). */
export interface AchievementCountPacket {
  kind: "demonis.achievementCount";
  charId: number;
  claimable: number;
}

/** `ZHA|L2|...` con 0 a 7 entradas (`AchievementRuntime.java:233-235`). */
export interface AchievementListPacket {
  kind: "demonis.achievementList";
  charId: number;
  page: number;
  pages: number;
  category: number;
  filter: number;
  categories: AchievementCategory[];
  summary: string;
  points: number;
  query: string;
  entries: AchievementEntry[];
}

/** `ZHA|D|...` (`AchievementRuntime.java:239-241`). */
export interface AchievementDetailPacket {
  kind: "demonis.achievementDetail";
  charId: number;
  id: number;
  name: string;
  state: AchievementState;
  description: string;
  objectives: AchievementObjective[];
  reward: string;
  scope: string;
  conditions: string[];
}

/** `ZHA|R|<charId>|<resumen>|<entradas>` (`AchievementRuntime.java:182-184`). */
export interface AchievementRewardsPacket {
  kind: "demonis.achievementRewards";
  charId: number;
  summary: string;
  entries: AchievementRewardEntry[];
}

/** `ZHA|P|<charId>|<entradas>` (`AchievementRuntime.java:195-197`). */
export interface AchievementPinnedPacket {
  kind: "demonis.achievementPinned";
  charId: number;
  entries: AchievementPinnedEntry[];
}

export type AchievementPacket =
  | AchievementCountPacket
  | AchievementListPacket
  | AchievementDetailPacket
  | AchievementRewardsPacket
  | AchievementPinnedPacket;

const OBJECTIVE_RE = /^(.*) : (\d+) \/ (\d+)$/;

function achievementState(
  text: string | undefined,
  what: string,
): AchievementState {
  const n = int(text, what);
  if (n !== 0 && n !== 1 && n !== 2 && n !== 3) {
    return fail(`${what}: estado invalido ${n}`);
  }
  return n;
}

function field(parts: readonly string[], index: number, what: string): string {
  const value = parts[index];
  if (value === undefined) return fail(`${what}: falta el campo ${index}`);
  return value;
}

function text(parts: readonly string[], index: number, what: string): string {
  return decodeJavaUrl(field(parts, index, what));
}

/** `<label> : <valor> / <cuenta>`; si no casa, `{ label: línea, value: 0, count: 0 }`. */
function objective(line: string): AchievementObjective {
  const m = OBJECTIVE_RE.exec(line);
  if (m === null) return { label: line, value: 0, count: 0 };
  return {
    label: m[1] ?? "",
    value: Number(m[2]),
    count: Number(m[3]),
  };
}

function objectives(encoded: string): AchievementObjective[] {
  const decoded = decodeJavaUrl(encoded);
  return decoded === "" ? [] : decoded.split("\n").map(objective);
}

function countPair(value: string, what: string): [number, number] {
  const m = /^(\d+)\/(\d+)$/.exec(value);
  if (m === null) return fail(`${what}: se esperaba hechos/total`);
  return [Number(m[1]), Number(m[2])];
}

function category(line: string): AchievementCategory {
  const parts = line.split("~");
  if (parts.length !== 4) return fail(`ZHA categoria: campos ${parts.length}`);
  return {
    name: parts[0] ?? "",
    done: int(parts[1], "ZHA categoria.done"),
    total: int(parts[2], "ZHA categoria.total"),
    points: int(parts[3], "ZHA categoria.points"),
  };
}

function entry(raw: string): AchievementEntry {
  const f = raw.split(";");
  if (f.length !== 9) return fail(`ZHA|L2 entrada: ${f.length} campos`);
  const [done, total] = countPair(
    field(f, 3, "ZHA|L2 entrada"),
    "ZHA|L2 progreso",
  );
  return {
    id: int(f[0], "ZHA|L2 entrada.id"),
    name: text(f, 1, "ZHA|L2 entrada"),
    state: achievementState(f[2], "ZHA|L2 entrada.state"),
    done,
    total,
    level: int(f[4], "ZHA|L2 entrada.level"),
    points: int(f[5], "ZHA|L2 entrada.points"),
    sourceId: int(f[6], "ZHA|L2 entrada.sourceId"),
    description: text(f, 7, "ZHA|L2 entrada"),
    percent: int(f[8], "ZHA|L2 entrada.percent"),
  };
}

// AchievementRuntime.java:177-179 (`available`)
function parseCount(line: string): AchievementCountPacket {
  const parts = line.split("|");
  if (parts.length !== 4) return fail(`ZHA|N: ${parts.length} campos`);
  return {
    kind: "demonis.achievementCount",
    charId: int(parts[2], "ZHA|N.charId"),
    claimable: int(parts[3], "ZHA|N.claimable"),
  };
}

// AchievementRuntime.java:233-235 (`show`)
function parseList(line: string): AchievementListPacket {
  const parts = line.split("|");
  if (parts.length < 11) return fail(`ZHA|L2: ${parts.length} campos`);
  const block = text(parts, 7, "ZHA|L2.categorias");
  return {
    kind: "demonis.achievementList",
    charId: int(parts[2], "ZHA|L2.charId"),
    page: int(parts[3], "ZHA|L2.page"),
    pages: int(parts[4], "ZHA|L2.pages"),
    category: int(parts[5], "ZHA|L2.category"),
    filter: int(parts[6], "ZHA|L2.filter"),
    categories: block === "" ? [] : block.split("\n").map(category),
    summary: text(parts, 8, "ZHA|L2.resumen"),
    points: int(parts[9], "ZHA|L2.points"),
    query: text(parts, 10, "ZHA|L2.query"),
    entries: parts.slice(11).map(entry),
  };
}

// AchievementRuntime.java:239-241 (`detail`)
function parseDetail(line: string): AchievementDetailPacket {
  const parts = line.split("|");
  if (parts.length !== 11) return fail(`ZHA|D: ${parts.length} campos`);
  const conditions = text(parts, 10, "ZHA|D.conditions");
  return {
    kind: "demonis.achievementDetail",
    charId: int(parts[2], "ZHA|D.charId"),
    id: int(parts[3], "ZHA|D.id"),
    name: text(parts, 4, "ZHA|D.name"),
    state: achievementState(parts[5], "ZHA|D.state"),
    description: text(parts, 6, "ZHA|D.description"),
    objectives: objectives(field(parts, 7, "ZHA|D.objectives")),
    reward: text(parts, 8, "ZHA|D.reward"),
    scope: text(parts, 9, "ZHA|D.scope"),
    conditions: conditions === "" ? [] : conditions.split("\n"),
  };
}

// AchievementRuntime.java:182-184 (`rewards`)
function parseRewards(line: string): AchievementRewardsPacket {
  const parts = line.split("|");
  if (parts.length < 4) return fail(`ZHA|R: ${parts.length} campos`);
  return {
    kind: "demonis.achievementRewards",
    charId: int(parts[2], "ZHA|R.charId"),
    summary: text(parts, 3, "ZHA|R.resumen"),
    entries: parts.slice(4).map((raw) => {
      const f = raw.split(";");
      if (f.length !== 3) return fail(`ZHA|R entrada: ${f.length} campos`);
      return {
        id: int(f[0], "ZHA|R entrada.id"),
        name: text(f, 1, "ZHA|R entrada"),
        reward: text(f, 2, "ZHA|R entrada"),
      };
    }),
  };
}

// AchievementRuntime.java:195-197 (`pinned`)
function parsePinned(line: string): AchievementPinnedPacket {
  const parts = line.split("|");
  if (parts.length < 3) return fail(`ZHA|P: ${parts.length} campos`);
  return {
    kind: "demonis.achievementPinned",
    charId: int(parts[2], "ZHA|P.charId"),
    entries: parts.slice(3).map((raw) => {
      const f = raw.split(";");
      if (f.length !== 4) return fail(`ZHA|P entrada: ${f.length} campos`);
      return {
        id: int(f[0], "ZHA|P entrada.id"),
        name: text(f, 1, "ZHA|P entrada"),
        state: achievementState(f[2], "ZHA|P entrada.state"),
        lines: objectives(field(f, 3, "ZHA|P entrada")),
      };
    }),
  };
}

/** Entradas de la familia. `ZHA|L2|` es prefijo propio (no hay `ZHA|L`). */
export const ACHIEVEMENT_ENTRIES: readonly FamilyEntry<AchievementPacket>[] = [
  {
    prefix: "ZHA|N|",
    kind: "demonis.achievementCount",
    source: "feature/achievements/AchievementRuntime.java:177-179",
    parse: parseCount,
  },
  {
    prefix: "ZHA|L2|",
    kind: "demonis.achievementList",
    source: "feature/achievements/AchievementRuntime.java:233-235",
    parse: parseList,
  },
  {
    prefix: "ZHA|D|",
    kind: "demonis.achievementDetail",
    source: "feature/achievements/AchievementRuntime.java:239-241",
    parse: parseDetail,
  },
  {
    prefix: "ZHA|R|",
    kind: "demonis.achievementRewards",
    source: "feature/achievements/AchievementRuntime.java:182-184",
    parse: parseRewards,
  },
  {
    prefix: "ZHA|P|",
    kind: "demonis.achievementPinned",
    source: "feature/achievements/AchievementRuntime.java:195-197",
    parse: parsePinned,
  },
];
