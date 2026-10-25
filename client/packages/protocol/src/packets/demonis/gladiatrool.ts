import type { FamilyEntry } from "../../entry";
import { fail } from "../../fields";
import { decodeJavaUrl } from "../../util/javaUrl";

/**
 * Gladiatrool de Demonis (sprint 29 T6): `YGS|<JSON>` S→C. Fuente:
 * `feature/gladiatrool/GladiaProtocol.java:28-39` (relativa a `02-game/src/`). El JSON viaja con
 * `URLEncoder.encode(json).replace("+","%20")`; `decodeJavaUrl` lo deshace. Las claves reales
 * (capturas `fixtures/golden/demonis/gladia-*`, informe `sprint-29-t1.md`) mandan sobre el texto
 * del sprint: sin partida no existe `run` y `incarnation` es `null`; `stats` tiene claves numéricas.
 *
 * El validador es a mano (sin dependencias): un campo obligatorio ausente o de tipo erróneo da
 * `malformed` (lo hace `parseServer` al capturar el `PacketFormatError`); un campo desconocido se
 * conserva tal cual en el objeto resultante (las interfaces llevan firma de índice).
 */

export type GladiaTonicKind = "STAT" | "SPELL" | "PASSIVE";
export type GladiaTonicGrade = "SIMPLE" | "MAGNUS" | "PERFECTUM" | "DIVINUS";
export type GladiaPhase =
  | "READY"
  | "FIGHT"
  | "SHOP"
  | "COMPLETE"
  | "LOST"
  | "ABANDONED"
  | "EXITED";

/** `GladiaState.java:24-26, 57-67`. */
export interface GladiaTonic {
  family: string;
  kind: GladiaTonicKind;
  grade: GladiaTonicGrade;
  tier: number;
  /** Id de hechizo (30xxx) si `kind` es `SPELL`; 0 en otro caso. */
  spell: number;
  resale: number;
  /** Claves numéricas (id de característica) como texto: `{"112":20}`. */
  stats: Record<string, number>;
  triggers: Array<Record<string, unknown>>;
  [extra: string]: unknown;
}

export interface GladiaOffer {
  /** `"<run.id>-<sala>-0-<n>"`. */
  id: string;
  tonic: GladiaTonic;
  price: number;
  bought: boolean;
  available: boolean;
  unavailableReason: string;
  [extra: string]: unknown;
}

export interface GladiaSpellInfo {
  tier: number;
  bestElement: boolean;
  [extra: string]: unknown;
}

export interface GladiaRun {
  id: string;
  incarnation: number;
  room: number;
  phase: GladiaPhase;
  coins: number;
  unconfirmedGains: number;
  shop: GladiaOffer[];
  /** Huecos 0..3. */
  slots: Array<GladiaTonic | null>;
  passive: GladiaTonic | null;
  spells: Record<string, GladiaSpellInfo>;
  [extra: string]: unknown;
}

export interface GladiaActions {
  reroll: number | null;
  /** `resale[0]` es el pasivo y `resale[1..4]` los huecos 0..3. */
  resale: Array<number | null>;
  [extra: string]: unknown;
}

export interface GladiaQuest {
  id: string;
  cycle: string;
  active: boolean;
  incarnation: number;
  objectives: string[];
  completed: string[];
  counts: Record<string, number>;
  quotas: Record<string, number>;
  expiresAt: number;
  [extra: string]: unknown;
}

export interface GladiaReward {
  key: string;
  template: number;
  name: string;
  enabled: boolean;
  price: number;
  reason: string;
  [extra: string]: unknown;
}

export interface GladiaLegacyReward {
  key: string;
  name: string;
  template: number;
  price: number;
  currency: string;
  reason: string;
  enabled: boolean;
  [extra: string]: unknown;
}

/** Vista pública del servidor (`GladiaProtocol.send`). */
export interface GladiaView {
  schema: number;
  revision: number;
  owner: number;
  gladiatons: number;
  medals: number;
  valiant: number;
  karnage: boolean;
  entries: number;
  /** Clase de la encarnación elegida (1..12) o `null`. */
  incarnation: number | null;
  /** Ausente si no hay partida. */
  run?: GladiaRun;
  server: number;
  actions: GladiaActions;
  canStart: boolean;
  quests: GladiaQuest[];
  rewards: GladiaReward[];
  legacyRewards: GladiaLegacyReward[];
  rewardShop: boolean;
  bouftea: boolean;
  [extra: string]: unknown;
}

/** `YGS|<JSON codificado>`. */
export interface GladiaStatePacket {
  kind: "demonis.gladiaState";
  state: GladiaView;
}

export type GladiaPacket = GladiaStatePacket;

type Obj = Record<string, unknown>;

function obj(v: unknown, what: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    return fail(`${what}: se esperaba un objeto`);
  }
  return v as Obj;
}

function num(v: unknown, what: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    return fail(`${what}: se esperaba un número`);
  }
  return v;
}

function str(v: unknown, what: string): string {
  if (typeof v !== "string") return fail(`${what}: se esperaba un texto`);
  return v;
}

function bool(v: unknown, what: string): boolean {
  if (typeof v !== "boolean") return fail(`${what}: se esperaba un booleano`);
  return v;
}

function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) return fail(`${what}: se esperaba una lista`);
  return v;
}

function oneOf<T extends string>(
  v: unknown,
  allowed: readonly T[],
  what: string,
): T {
  const text = str(v, what);
  if (!(allowed as readonly string[]).includes(text)) {
    return fail(`${what}: valor desconocido ${JSON.stringify(text)}`);
  }
  return text as T;
}

function numOrNull(v: unknown, what: string): number | null {
  return v === null ? null : num(v, what);
}

function numberMap(v: unknown, what: string): Record<string, number> {
  const o = obj(v, what);
  for (const key of Object.keys(o)) num(o[key], `${what}.${key}`);
  return o as Record<string, number>;
}

function tonic(v: unknown, what: string): GladiaTonic {
  const o = obj(v, what);
  return {
    ...o,
    family: str(o.family, `${what}.family`),
    kind: oneOf(o.kind, ["STAT", "SPELL", "PASSIVE"], `${what}.kind`),
    grade: oneOf(
      o.grade,
      ["SIMPLE", "MAGNUS", "PERFECTUM", "DIVINUS"],
      `${what}.grade`,
    ),
    tier: num(o.tier, `${what}.tier`),
    spell: num(o.spell, `${what}.spell`),
    resale: num(o.resale, `${what}.resale`),
    stats: numberMap(o.stats, `${what}.stats`),
    triggers: arr(o.triggers, `${what}.triggers`).map((t, i) =>
      obj(t, `${what}.triggers[${i}]`),
    ),
  };
}

function tonicOrNull(v: unknown, what: string): GladiaTonic | null {
  return v === null ? null : tonic(v, what);
}

function offer(v: unknown, what: string): GladiaOffer {
  const o = obj(v, what);
  return {
    ...o,
    id: str(o.id, `${what}.id`),
    tonic: tonic(o.tonic, `${what}.tonic`),
    price: num(o.price, `${what}.price`),
    bought: bool(o.bought, `${what}.bought`),
    available: bool(o.available, `${what}.available`),
    unavailableReason: str(o.unavailableReason, `${what}.unavailableReason`),
  };
}

function run(v: unknown): GladiaRun {
  const o = obj(v, "run");
  const slots = arr(o.slots, "run.slots");
  if (slots.length !== 4) return fail(`run.slots: ${slots.length} huecos`);
  const spells = obj(o.spells, "run.spells");
  const spellOut: Record<string, GladiaSpellInfo> = {};
  for (const key of Object.keys(spells)) {
    const s = obj(spells[key], `run.spells.${key}`);
    spellOut[key] = {
      ...s,
      tier: num(s.tier, `run.spells.${key}.tier`),
      bestElement: bool(s.bestElement, `run.spells.${key}.bestElement`),
    };
  }
  return {
    ...o,
    id: str(o.id, "run.id"),
    incarnation: num(o.incarnation, "run.incarnation"),
    room: num(o.room, "run.room"),
    phase: oneOf(
      o.phase,
      ["READY", "FIGHT", "SHOP", "COMPLETE", "LOST", "ABANDONED", "EXITED"],
      "run.phase",
    ),
    coins: num(o.coins, "run.coins"),
    unconfirmedGains: num(o.unconfirmedGains, "run.unconfirmedGains"),
    shop: arr(o.shop, "run.shop").map((e, i) => offer(e, `run.shop[${i}]`)),
    slots: slots.map((s, i) => tonicOrNull(s, `run.slots[${i}]`)),
    passive: tonicOrNull(o.passive, "run.passive"),
    spells: spellOut,
  };
}

function actions(v: unknown): GladiaActions {
  const o = obj(v, "actions");
  const resale = arr(o.resale, "actions.resale");
  if (resale.length !== 5) {
    return fail(`actions.resale: ${resale.length} entradas`);
  }
  return {
    ...o,
    reroll: numOrNull(o.reroll, "actions.reroll"),
    resale: resale.map((r, i) => numOrNull(r, `actions.resale[${i}]`)),
  };
}

function stringList(v: unknown, what: string): string[] {
  return arr(v, what).map((s, i) => str(s, `${what}[${i}]`));
}

function quest(v: unknown, what: string): GladiaQuest {
  const o = obj(v, what);
  return {
    ...o,
    id: str(o.id, `${what}.id`),
    cycle: str(o.cycle, `${what}.cycle`),
    active: bool(o.active, `${what}.active`),
    incarnation: num(o.incarnation, `${what}.incarnation`),
    objectives: stringList(o.objectives, `${what}.objectives`),
    completed: stringList(o.completed, `${what}.completed`),
    counts: numberMap(o.counts, `${what}.counts`),
    quotas: numberMap(o.quotas, `${what}.quotas`),
    expiresAt: num(o.expiresAt, `${what}.expiresAt`),
  };
}

function reward(v: unknown, what: string): GladiaReward {
  const o = obj(v, what);
  return {
    ...o,
    key: str(o.key, `${what}.key`),
    template: num(o.template, `${what}.template`),
    name: str(o.name, `${what}.name`),
    enabled: bool(o.enabled, `${what}.enabled`),
    price: num(o.price, `${what}.price`),
    reason: str(o.reason, `${what}.reason`),
  };
}

function legacyReward(v: unknown, what: string): GladiaLegacyReward {
  const o = obj(v, what);
  return {
    ...o,
    key: str(o.key, `${what}.key`),
    name: str(o.name, `${what}.name`),
    template: num(o.template, `${what}.template`),
    price: num(o.price, `${what}.price`),
    currency: str(o.currency, `${what}.currency`),
    reason: str(o.reason, `${what}.reason`),
    enabled: bool(o.enabled, `${what}.enabled`),
  };
}

/** Valida el JSON ya decodificado; exportado para los tests. */
export function validateGladiaView(json: unknown): GladiaView {
  const o = obj(json, "YGS");
  const schema = num(o.schema, "YGS.schema");
  if (schema !== 1) return fail(`YGS.schema: version ${schema} no soportada`);
  const base = {
    ...o,
    schema,
    revision: num(o.revision, "YGS.revision"),
    owner: num(o.owner, "YGS.owner"),
    gladiatons: num(o.gladiatons, "YGS.gladiatons"),
    medals: num(o.medals, "YGS.medals"),
    valiant: num(o.valiant, "YGS.valiant"),
    karnage: bool(o.karnage, "YGS.karnage"),
    entries: num(o.entries, "YGS.entries"),
    incarnation: numOrNull(o.incarnation, "YGS.incarnation"),
    server: num(o.server, "YGS.server"),
    actions: actions(o.actions),
    canStart: bool(o.canStart, "YGS.canStart"),
    quests: arr(o.quests, "YGS.quests").map((q, i) =>
      quest(q, `YGS.quests[${i}]`),
    ),
    rewards: arr(o.rewards, "YGS.rewards").map((r, i) =>
      reward(r, `YGS.rewards[${i}]`),
    ),
    legacyRewards: arr(o.legacyRewards, "YGS.legacyRewards").map((r, i) =>
      legacyReward(r, `YGS.legacyRewards[${i}]`),
    ),
    rewardShop: bool(o.rewardShop, "YGS.rewardShop"),
    bouftea: bool(o.bouftea, "YGS.bouftea"),
  };
  // `run` solo existe con partida (`GladiaProtocol.java:30`): `null` o ausente = sin partida.
  const { run: rawRun, ...withoutRun } = base as typeof base & {
    run?: unknown;
  };
  if (rawRun === undefined || rawRun === null) return withoutRun as GladiaView;
  return { ...withoutRun, run: run(rawRun) } as GladiaView;
}

// feature/gladiatrool/GladiaProtocol.java:39 (`YGS|` + JSON codificado, hasta 40 000 caracteres)
function parseState(line: string): GladiaStatePacket {
  const body = line.slice("YGS|".length);
  let json: unknown;
  try {
    json = JSON.parse(decodeJavaUrl(body));
  } catch {
    return fail("YGS: JSON invalido");
  }
  return { kind: "demonis.gladiaState", state: validateGladiaView(json) };
}

/** Entradas de la familia. */
export const GLADIATROOL_ENTRIES: readonly FamilyEntry<GladiaPacket>[] = [
  {
    prefix: "YGS|",
    kind: "demonis.gladiaState",
    source: "feature/gladiatrool/GladiaProtocol.java:28-39",
    parse: parseState,
  },
];
