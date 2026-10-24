import type { FamilyEntry } from "../entry";
import { fail, rest } from "../fields";
import { type ItemEffect, parseItemEffects } from "../items/itemString";

/**
 * Familia `fm` (sprint 26 T2): taller de forjamagia moderno de Demonis, `YFM|<json codificado>`.
 * El servidor responde `URLEncoder.encode(json, UTF-8)` con `+` sustituido por `%20`
 * (`feature/maging/ModernFmRuntime.java:141`); aquí se aplica `decodeURIComponent` y `JSON.parse`.
 * Las claves de `Rarity` y las del `refused` previo a la sesión llegan en orden no fijo
 * (`Map.of`), así que no se depende del orden. Fuentes relativas a `02-game/src/`.
 */

/** Runa del jugador (`state()`, `ModernFmRuntime.java:133-139`). `effect` ya viene en decimal. */
export interface FmRuneStock {
  template: number;
  inventory: number;
  bank: number;
  effect: number;
  bonus: number;
}

/** Rareza (`feature/rarity/ItemRarity.java:77`). `reference` es el `statsTemplate` efectivo. */
export interface FmRarity {
  raw: number;
  tier: 0 | 1 | 2 | 3;
  label: string;
  percent: number;
  color: string;
  reference: string;
}

/** Objeto admisible del taller: solo guid, pozo y rareza (`ModernFmRuntime.java:133`). */
export interface FmEquipment {
  guid: number;
  puit: number;
  rarity: FmRarity;
}

/** Objeto de `object` y `before` (`ModernFmRuntime.java:132`). `effects` va sin `f186`. */
export interface FmObject {
  guid: number;
  template: number;
  quantity: number;
  effects: ItemEffect[];
  puit: number;
  rarity: FmRarity;
}

/** Resultado de un intento confirmado (`ModernFmRuntime.java:116`; `job/JobAction.java:1774`). */
export interface FmResult {
  object: FmObject;
  before: FmObject;
  rune: number;
  effect: number;
  outcome: "SC" | "SN" | "EC";
  source: "bank" | "inventory";
}

export type FmStatus = "ready" | "confirmed" | "refused" | "uncertain";

/**
 * `YFM|<json>`. `session`, `seq`, `runes` y `equipment` son `null` en un `refused` previo a la
 * sesión (sin taller); `result` solo existe con `status: "confirmed"`.
 */
export interface FmPacket {
  kind: "demonis.fm";
  owner: number;
  session: string | null;
  seq: number | null;
  status: FmStatus;
  notice: string | null;
  runes: FmRuneStock[] | null;
  equipment: FmEquipment[] | null;
  result: FmResult | null;
}

type Json = Record<string, unknown>;

/** Id del pseudoefecto de rareza `f186` (`object/GameObject.java:898-903`). */
const RARITY_EFFECT_ID = 0xf186;

function obj(value: unknown, what: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail(`YFM: ${what} no es un objeto`);
  }
  return value as Json;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    return fail(`YFM: ${what} no es un entero seguro`);
  }
  return value;
}

function str(value: unknown, what: string): string {
  if (typeof value !== "string") return fail(`YFM: ${what} no es texto`);
  return value;
}

/** `guid` llega como texto decimal. */
function guid(value: unknown, what: string): number {
  const text = str(value, what);
  if (!/^[0-9]{1,16}$/.test(text)) return fail(`YFM: ${what} invalido ${text}`);
  const n = Number(text);
  if (!Number.isSafeInteger(n)) return fail(`YFM: ${what} fuera de rango`);
  return n;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) return fail(`YFM: ${what} no es una lista`);
  return value;
}

function rarity(value: unknown, what: string): FmRarity {
  const r = obj(value, what);
  const tier = num(r.tier, `${what}.tier`);
  if (tier !== 0 && tier !== 1 && tier !== 2 && tier !== 3) {
    return fail(`YFM: ${what}.tier invalido ${tier}`);
  }
  return {
    raw: num(r.raw, `${what}.raw`),
    tier,
    label: str(r.label, `${what}.label`),
    percent: num(r.percent, `${what}.percent`),
    color: str(r.color, `${what}.color`),
    reference: str(r.reference, `${what}.reference`),
  };
}

function fmObject(value: unknown, what: string): FmObject {
  const o = obj(value, what);
  return {
    guid: guid(o.guid, `${what}.guid`),
    template: num(o.template, `${what}.template`),
    quantity: num(o.quantity, `${what}.quantity`),
    effects: parseItemEffects(
      str(o.stats, `${what}.stats`),
      `${what}.stats`,
    ).filter((e) => e.id !== RARITY_EFFECT_ID),
    puit: num(o.puit, `${what}.puit`),
    rarity: rarity(o.rarity, `${what}.rarity`),
  };
}

function runeStock(value: unknown, index: number): FmRuneStock {
  const what = `runes[${index}]`;
  const r = obj(value, what);
  return {
    template: num(r.template, `${what}.template`),
    inventory: num(r.inventory, `${what}.inventory`),
    bank: num(r.bank, `${what}.bank`),
    effect: num(r.effect, `${what}.effect`),
    bonus: num(r.bonus, `${what}.bonus`),
  };
}

function equipment(value: unknown, index: number): FmEquipment {
  const what = `equipment[${index}]`;
  const e = obj(value, what);
  return {
    guid: guid(e.guid, `${what}.guid`),
    puit: num(e.puit, `${what}.puit`),
    rarity: rarity(e.rarity, `${what}.rarity`),
  };
}

function result(j: Json): FmResult {
  const outcome = j.outcome;
  if (outcome !== "SC" && outcome !== "SN" && outcome !== "EC") {
    return fail(`YFM: outcome invalido ${String(outcome)}`);
  }
  const source = j.source;
  if (source !== "bank" && source !== "inventory") {
    return fail(`YFM: source invalido ${String(source)}`);
  }
  return {
    object: fmObject(j.object, "object"),
    before: fmObject(j.before, "before"),
    rune: num(j.rune, "rune"),
    effect: num(j.effect, "effect"),
    outcome,
    source,
  };
}

// feature/maging/ModernFmRuntime.java:133-141 (`state()` y `encode()`); sin sesion: :61
function parseFm(line: string): FmPacket {
  const body = rest(line, "YFM|");
  let json: unknown;
  try {
    json = JSON.parse(decodeURIComponent(body));
  } catch {
    return fail("YFM: json mal codificado");
  }
  const j = obj(json, "raiz");
  if (j.schema !== 1) {
    return fail(`YFM: schema no soportado ${String(j.schema)}`);
  }
  const status = j.status;
  if (
    status !== "ready" &&
    status !== "confirmed" &&
    status !== "refused" &&
    status !== "uncertain"
  ) {
    return fail(`YFM: status invalido ${String(status)}`);
  }
  return {
    kind: "demonis.fm",
    owner: num(j.owner, "owner"),
    session: j.session === undefined ? null : str(j.session, "session"),
    seq: j.seq === undefined ? null : num(j.seq, "seq"),
    status,
    notice: j.notice === undefined ? null : str(j.notice, "notice"),
    runes:
      j.runes === undefined
        ? null
        : list(j.runes, "runes").map((r, i) => runeStock(r, i)),
    equipment:
      j.equipment === undefined
        ? null
        : list(j.equipment, "equipment").map((e, i) => equipment(e, i)),
    result: status === "confirmed" ? result(j) : null,
  };
}

/** Entradas de la familia (`YFM|`). */
export const FM_ENTRIES: readonly FamilyEntry<FmPacket>[] = [
  {
    prefix: "YFM|",
    kind: "demonis.fm",
    source: "feature/maging/ModernFmRuntime.java:132-141",
    parse: parseFm,
  },
];
