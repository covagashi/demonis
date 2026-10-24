/**
 * Ayudas de los tests del taller de forjamagia moderno (sprint 26 T4 y T5): lang sintético,
 * constructores de líneas `YFM|` con el formato de los goldens `fixtures/golden/fm/` y un mundo
 * con el taller de cinturones (skill 164) ya abierto.
 */

import { handleIntent } from "../../src/intents/index";
import type { Intent, IntentOutcome } from "../../src/intents/types";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

export const SESSION = "f9c106b4-a678-45c8-88a9-359090b90373";
export const BELT_REF = "7b#b#f#0#1d5+10,7d#b#f#0#1d5+10";

export const LANG: LangData = {
  items: {
    I: {
      u: {
        "8124": { n: "Cinturón del Paisano", l: 20, t: 10 },
        "252": { n: "Cinturón fijo", l: 1, t: 10 },
        "1519": { n: "Runa Fo", l: 1, t: 78 },
        "1525": { n: "Runa Cha", l: 1, t: 78 },
        "1550": { n: "Runa Pa Cha", l: 1, t: 78 },
        "7508": { n: "Runa de Firma", l: 1, t: 50 },
      },
    },
  },
  itemstats: { ISTA: { "8124": BELT_REF } },
  effects: {
    E: {
      "118": { d: "#1 Fuerza" },
      "123": { d: "#1 Suerte" },
      "125": { d: "#1 Vitalidad" },
    },
  },
  skills: { SK: { "164": { d: "Mejorar un cinturón", j: 62 } } },
  jobs: { J: { "62": { n: "Zapateromago" } } },
};

export const hex = (n: number): string => n.toString(16);

export function yfm(json: Record<string, unknown>): string {
  return `YFM|${encodeURIComponent(JSON.stringify(json))}`;
}

const RARITY_COMMON = {
  raw: 100,
  tier: 0,
  label: "Común",
  percent: 100,
  color: "#FFFFFF",
};

export function equipmentEntry(guid: number, reference = BELT_REF, puit = 0) {
  return {
    guid: String(guid),
    puit,
    rarity: { ...RARITY_COMMON, reference },
  };
}

export interface RuneJson {
  template: number;
  inventory: number;
  bank: number;
  effect: number;
  bonus: number;
}

export const RUNE_FO: RuneJson = {
  template: 1519,
  inventory: 20,
  bank: 0,
  effect: 118,
  bonus: 1,
};
export const RUNE_CHA: RuneJson = {
  template: 1525,
  inventory: 1,
  bank: 2,
  effect: 123,
  bonus: 1,
};
export const RUNE_PA_CHA: RuneJson = {
  template: 1550,
  inventory: 2,
  bank: 0,
  effect: 123,
  bonus: 3,
};

function runes(list: readonly RuneJson[]) {
  return list.map((r) => ({ ...r }));
}

export interface ReadyOptions {
  seq?: number;
  session?: string;
  runes?: readonly RuneJson[];
  equipment?: readonly number[];
  owner?: number;
}

export function ready(o: ReadyOptions = {}): string {
  return yfm({
    schema: 1,
    owner: o.owner ?? 38,
    session: o.session ?? SESSION,
    seq: o.seq ?? 0,
    status: "ready",
    runes: runes(o.runes ?? [RUNE_FO, RUNE_CHA, RUNE_PA_CHA]),
    equipment: (o.equipment ?? [569096, 569101]).map((g) => equipmentEntry(g)),
  });
}

export function refused(
  seq: number,
  notice: string,
  o: ReadyOptions = {},
): string {
  return yfm({
    schema: 1,
    owner: o.owner ?? 38,
    session: o.session ?? SESSION,
    seq,
    status: "refused",
    notice,
    runes: runes(o.runes ?? [RUNE_FO, RUNE_CHA, RUNE_PA_CHA]),
    equipment: (o.equipment ?? [569096, 569101]).map((g) => equipmentEntry(g)),
  });
}

export function refusedNoSession(notice: string, owner = 38): string {
  return yfm({ schema: 1, owner, status: "refused", notice });
}

export function uncertain(seq: number, o: ReadyOptions = {}): string {
  return yfm({
    schema: 1,
    owner: o.owner ?? 38,
    session: o.session ?? SESSION,
    seq,
    status: "uncertain",
    notice:
      "Résultat non confirmé. Ne pas relancer ; reconnectez après réconciliation.",
    runes: runes(o.runes ?? [RUNE_FO]),
    equipment: (o.equipment ?? [569096]).map((g) => equipmentEntry(g)),
  });
}

export interface ObjectJson {
  guid: number;
  template?: number;
  quantity?: number;
  stats: string;
  puit?: number;
}

function objectJson(o: ObjectJson) {
  return {
    guid: String(o.guid),
    template: o.template ?? 8124,
    quantity: o.quantity ?? 1,
    stats: `${o.stats},f186#64#0#0#0d0+0`,
    puit: o.puit ?? 0,
    rarity: { ...RARITY_COMMON, reference: BELT_REF },
  };
}

export interface ConfirmedOptions extends ReadyOptions {
  seq: number;
  before: ObjectJson;
  after: ObjectJson;
  rune: number;
  effect: number;
  outcome?: "SC" | "SN" | "EC";
  source?: "bank" | "inventory";
}

export function confirmed(o: ConfirmedOptions): string {
  return yfm({
    schema: 1,
    owner: o.owner ?? 38,
    session: o.session ?? SESSION,
    seq: o.seq,
    status: "confirmed",
    runes: runes(o.runes ?? [RUNE_FO]),
    equipment: (o.equipment ?? [o.after.guid]).map((g) => equipmentEntry(g)),
    object: objectJson(o.after),
    before: objectJson(o.before),
    rune: o.rune,
    effect: o.effect,
    outcome: o.outcome ?? "SC",
    source: o.source ?? "inventory",
  });
}

/** `OAKO<guid>~<plantilla>~<cantidad>~~<efectos>~100;` (inventario). */
export function oako(
  guid: number,
  template: number,
  quantity = 1,
  effects = "",
): string {
  return `OAKO${hex(guid)}~${hex(template)}~${hex(quantity)}~~${effects}~100;`;
}

export const BELT_STATS = "7b#c#0#0#0d0+12,7d#d#0#0#0d0+13";

export interface WorkshopOptions {
  skill?: number;
  jobLevel?: number;
  extra?: readonly string[];
}

/** Mundo con el oficio 62, cinturones en la bolsa y el `ECK3` abierto (sin `ready` todavía). */
export function opening(o: WorkshopOptions = {}): SessionState {
  const lines = [
    "JS|62;164~1~0~0~100",
    `JX|62;${o.jobLevel ?? 10};1911;1911;2330;`,
    oako(569096, 8124, 1, `${BELT_STATS},f186#64#0#0#0d0+0`),
    oako(569101, 252, 2, "7d#2#0#0#0d0+2"),
    ...(o.extra ?? []),
    `ECK3|3;${o.skill ?? 164}`,
  ];
  return feed(reduce, worldState(), lines);
}

/** `opening` más el primer `ready` (seq 0). */
export function readyWorld(o: WorkshopOptions = {}): SessionState {
  return feed(reduce, opening(o), [ready()]);
}

export function fmOf(state: SessionState) {
  const fm = state.demonis.fm;
  if (fm === null) throw new Error("sin taller moderno");
  return fm;
}

export function sentLines(o: IntentOutcome): string[] {
  return o.effects.flatMap((e) => (e.type === "send" ? [e.line] : []));
}

/** Aplica la intención, exige que se acepte y devuelve estado y líneas enviadas. */
export function run(
  state: SessionState,
  intent: Intent,
  now = 10_000,
): { state: SessionState; lines: string[] } {
  const o = handleIntent(state, intent, now, LANG);
  if (!o.result.ok) {
    throw new Error(`${intent.type} rechazada: ${o.result.reason}`);
  }
  return { state: o.state, lines: sentLines(o) };
}

/** Aplica la intención y devuelve el motivo del rechazo; comprueba que no cambia nada. */
export function refusal(
  state: SessionState,
  intent: Intent,
  now = 10_000,
): string {
  const o = handleIntent(state, intent, now, LANG);
  if (o.result.ok) throw new Error(`${intent.type} aceptada`);
  if (o.state !== state || o.effects.length !== 0) {
    throw new Error(`${intent.type} rechazada con efectos`);
  }
  return o.result.reason;
}

/** Estado con objeto y runa elegidos, listo para intentar. */
export function armed(state = readyWorld()): SessionState {
  let s = run(state, { type: "fmSelectObject", guid: 569096 }).state;
  s = run(s, { type: "fmSelectRune", template: 1550 }).state;
  return s;
}
