import type { FamilyEntry } from "../entry";
import { fail, rest } from "../fields";
import { type ItemEffect, parseItemEffects } from "../items/itemString";

/**
 * Fabricación con bolsa y banco de Demonis (sprint 48, H58): `YCF|<json codificado>`. Como `YFM`, el
 * servidor manda `URLEncoder.encode(json, UTF-8)` con `+` sustituido por `%20`
 * (`feature/craft/BankCraftRuntime.java:50-93`, `send`); aquí `decodeURIComponent` y `JSON.parse`.
 * El `refused` previo a la sesión (marcador `craft-bank/enabled` ausente, sin taller...) solo trae
 * `owner`, `status` y `notice`.
 */

/** Existencias de una plantilla: en la bolsa y en el banco (`state()`, objetos sueltos). */
export interface BankCraftStock {
  template: number;
  bag: number;
  bank: number;
}

/** Receta del oficio del taller (`state()`): `supported` falso = solo el taller clásico. */
export interface BankCraftRecipe {
  template: number;
  ingredients: { template: number; need: number }[];
  supported: boolean;
  cases: number;
}

export type BankCraftStatus = "ready" | "confirmed" | "refused" | "uncertain";

/** Resultado de una fabricación confirmada (`receive`, `out.put("success", ...)`). */
export interface BankCraftResult {
  success: boolean;
  count: number;
  template: number;
  xp: number;
  /** Último objeto creado; `null` si no se creó ninguno (fallo normal). */
  object: {
    guid: number;
    template: number;
    quantity: number;
    effects: ItemEffect[];
  } | null;
}

export interface BankCraftPacket {
  kind: "demonis.bankCraft";
  owner: number;
  session: string | null;
  seq: number | null;
  status: BankCraftStatus;
  notice: string | null;
  skill: number | null;
  level: number | null;
  stock: BankCraftStock[] | null;
  recipes: BankCraftRecipe[] | null;
  result: BankCraftResult | null;
}

type Json = Record<string, unknown>;

function obj(value: unknown, what: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail(`YCF: ${what} no es un objeto`);
  }
  return value as Json;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    return fail(`YCF: ${what} no es un entero seguro`);
  }
  return value;
}

function str(value: unknown, what: string): string {
  if (typeof value !== "string") return fail(`YCF: ${what} no es texto`);
  return value;
}

function bool(value: unknown, what: string): boolean {
  if (typeof value !== "boolean") return fail(`YCF: ${what} no es booleano`);
  return value;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) return fail(`YCF: ${what} no es una lista`);
  return value;
}

const optional = <T>(value: unknown, read: (v: unknown) => T): T | null =>
  value === undefined ? null : read(value);

function stock(value: unknown, i: number): BankCraftStock {
  const s = obj(value, `stock[${i}]`);
  return {
    template: num(s.template, `stock[${i}].template`),
    bag: num(s.bag, `stock[${i}].bag`),
    bank: num(s.bank, `stock[${i}].bank`),
  };
}

function recipe(value: unknown, i: number): BankCraftRecipe {
  const what = `recipes[${i}]`;
  const r = obj(value, what);
  return {
    template: num(r.template, `${what}.template`),
    ingredients: list(r.ingredients, `${what}.ingredients`).map((v, k) => {
      const ing = obj(v, `${what}.ingredients[${k}]`);
      return {
        template: num(ing.template, `${what}.ingredients[${k}].template`),
        need: num(ing.need, `${what}.ingredients[${k}].need`),
      };
    }),
    supported: bool(r.supported, `${what}.supported`),
    cases: num(r.cases, `${what}.cases`),
  };
}

function resultOf(j: Json): BankCraftResult {
  let object: BankCraftResult["object"] = null;
  if (j.object !== undefined) {
    const o = obj(j.object, "object");
    const guidText = str(o.guid, "object.guid");
    if (!/^[0-9]{1,16}$/.test(guidText)) fail(`YCF: object.guid ${guidText}`);
    object = {
      guid: Number(guidText),
      template: num(o.template, "object.template"),
      quantity: num(o.quantity, "object.quantity"),
      effects: parseItemEffects(str(o.stats, "object.stats"), "object.stats"),
    };
  }
  return {
    success: bool(j.success, "success"),
    count: num(j.count, "count"),
    template: num(j.template, "template"),
    xp: num(j.xp, "xp"),
    object,
  };
}

// feature/craft/BankCraftRuntime.java:50-93 (`receive`, `state`, `send`)
function parseBankCraft(line: string): BankCraftPacket {
  const body = rest(line, "YCF|");
  let json: unknown;
  try {
    json = JSON.parse(decodeURIComponent(body));
  } catch {
    return fail("YCF: json mal codificado");
  }
  const j = obj(json, "raiz");
  if (j.schema !== undefined && j.schema !== 1) {
    return fail(`YCF: schema no soportado ${String(j.schema)}`);
  }
  const status = j.status;
  if (
    status !== "ready" &&
    status !== "confirmed" &&
    status !== "refused" &&
    status !== "uncertain"
  ) {
    return fail(`YCF: status invalido ${String(status)}`);
  }
  return {
    kind: "demonis.bankCraft",
    owner: num(j.owner, "owner"),
    session: optional(j.session, (v) => str(v, "session")),
    seq: optional(j.seq, (v) => num(v, "seq")),
    status,
    notice: optional(j.notice, (v) => str(v, "notice")),
    skill: optional(j.skill, (v) => num(v, "skill")),
    level: optional(j.level, (v) => num(v, "level")),
    stock: optional(j.stock, (v) => list(v, "stock").map(stock)),
    recipes: optional(j.recipes, (v) => list(v, "recipes").map(recipe)),
    result: status === "confirmed" ? resultOf(j) : null,
  };
}

/** Entradas de la familia (`YCF|`). */
export const BANK_CRAFT_ENTRIES: readonly FamilyEntry<BankCraftPacket>[] = [
  {
    prefix: "YCF|",
    kind: "demonis.bankCraft",
    source: "feature/craft/BankCraftRuntime.java:50-93",
    parse: parseBankCraft,
  },
];
