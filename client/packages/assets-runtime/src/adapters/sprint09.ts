/**
 * Única conversión entre el JSON de efectos que publica el sprint 09 (`spells/<gfx>/meta.json` y
 * `program.json`) y la vista de runtime de `spellFxTypes.ts` (sprint 18, T3). Si el pipeline
 * cambia de formato, solo cambia este fichero. Firma congelada por T1.
 *
 * - Los alias (`{ alias: "root" }`) se siguen hasta el símbolo real (el pipeline no los encadena,
 *   pero aquí se tolera y se corta un ciclo).
 * - El runtime lee `root`, `move`, `shoot` y `duplicate`; `effect` y `effet` no se publican.
 * - Eventos: `f` pasa a `frame`; los `remove` con `scope: "clip"` borran un clip anidado, no el
 *   efecto, y se descartan. En un símbolo sin bucle (`loopFrom === null`) se añade `stop` en el
 *   último frame, salvo que ya haya un `remove` del efecto (el clip se borra solo).
 */

import type {
  SpellFxBakedSymbol,
  SpellFxEvent,
  SpellFxFrame,
  SpellFxMeta,
  SpellFxProgram,
  SpellFxSymbol,
  SpellFxSymbolName,
} from "../spellFxTypes";

type Obj = Record<string, unknown>;

const SYMBOL_NAMES: readonly SpellFxSymbolName[] = [
  "root",
  "move",
  "shoot",
  "duplicate",
];
const CLASSES: ReadonlySet<string> = new Set([
  "timeline",
  "parametric",
  "procedural",
  "noAs",
]);
const ANCHORS: ReadonlySet<string> = new Set(["cellFrom", "cellTo"]);

function obj(value: unknown, what: string): Obj {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${what}: se esperaba un objeto`);
  }
  return value as Obj;
}

function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${what}: se esperaba un número`);
  }
  return value;
}

function pair(value: unknown, what: string): readonly [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${what}: se esperaba [x, y]`);
  }
  return [num(value[0], `${what}[0]`), num(value[1], `${what}[1]`)];
}

function adaptEvents(
  raw: unknown,
  frames: number,
  loopFrom: number | null,
  what: string,
): SpellFxEvent[] {
  if (!Array.isArray(raw)) throw new Error(`${what}: se esperaba una lista`);
  const events: SpellFxEvent[] = [];
  let removes = false;
  for (const [i, item] of raw.entries()) {
    const e = obj(item, `${what}[${i}]`);
    const frame = num(e.f, `${what}[${i}].f`);
    const type = e.type;
    if (type === "sound") {
      if (typeof e.id !== "string") {
        throw new Error(`${what}[${i}].id: se esperaba una cadena`);
      }
      events.push({ frame, type, soundId: e.id });
    } else if (type === "end") {
      events.push({ frame, type });
    } else if (type === "remove") {
      if (e.scope === "clip") continue;
      removes = true;
      events.push({ frame, type });
    } else {
      throw new Error(`${what}[${i}].type: evento desconocido`);
    }
  }
  if (loopFrom === null && !removes) {
    events.push({ frame: frames - 1, type: "stop" });
  }
  return events;
}

function adaptBaked(raw: Obj, what: string): SpellFxBakedSymbol {
  const frames = num(raw.frames, `${what}.frames`);
  const loopFrom =
    raw.loopFrom === null ? null : num(raw.loopFrom, `${what}.loopFrom`);
  const bounds = raw.boundsPx;
  if (!Array.isArray(bounds) || bounds.length !== 4) {
    throw new Error(`${what}.boundsPx: se esperaban 4 números`);
  }
  const baked = raw.bakedFrames;
  if (!Array.isArray(baked) || baked.length === 0) {
    throw new Error(`${what}.bakedFrames: se esperaba una lista`);
  }
  const bakedFrames: SpellFxFrame[] = baked.map((item, i) => {
    const f = obj(item, `${what}.bakedFrames[${i}]`);
    if (typeof f.tex !== "string") {
      throw new Error(`${what}.bakedFrames[${i}].tex: se esperaba una cadena`);
    }
    return {
      tex: f.tex,
      origin: pair(f.origin, `${what}.bakedFrames[${i}].origin`),
    };
  });
  return {
    kind: "baked",
    frames,
    loopFrom,
    leadIn: num(raw.leadIn, `${what}.leadIn`),
    boundsPx: [
      num(bounds[0], `${what}.boundsPx[0]`),
      num(bounds[1], `${what}.boundsPx[1]`),
      num(bounds[2], `${what}.boundsPx[2]`),
      num(bounds[3], `${what}.boundsPx[3]`),
    ],
    anchorOffset:
      raw.anchorOffset === undefined
        ? null
        : pair(raw.anchorOffset, `${what}.anchorOffset`),
    bakedFrames,
    events: adaptEvents(raw.events, frames, loopFrom, `${what}.events`),
  };
}

function resolveSymbol(symbols: Obj, name: string): SpellFxSymbol | null {
  let key = name;
  const seen = new Set<string>();
  for (;;) {
    const raw = symbols[key];
    if (raw === undefined) return null;
    const s = obj(raw, `symbols.${key}`);
    if (typeof s.alias !== "string") {
      if (s.program === true) {
        return {
          kind: "program",
          frames: num(s.frames, `symbols.${key}.frames`),
        };
      }
      return adaptBaked(s, `symbols.${key}`);
    }
    if (seen.has(key)) throw new Error(`symbols.${key}: alias cíclico`);
    seen.add(key);
    key = s.alias;
  }
}

/**
 * `meta` (JSON de `meta.json`) y `program` (JSON de `program.json`, o `null` si no hay) a
 * `SpellFxMeta`. Lanza `Error` si el `schema` no es el esperado o falta un campo obligatorio (la
 * biblioteca lo convierte en aviso y `null`).
 */
export function adaptSpellFxMeta(meta: unknown, program: unknown): SpellFxMeta {
  const m = obj(meta, "meta.json");
  if (m.schema !== 1) throw new Error("meta.json: schema no soportado");
  const cls = m.cls;
  if (typeof cls !== "string" || !CLASSES.has(cls)) {
    throw new Error("meta.json: cls desconocida");
  }
  const gfx = typeof m.gfx === "number" ? String(m.gfx) : m.gfx;
  if (typeof gfx !== "string") throw new Error("meta.json: falta gfx");
  const anchor = m.anchor ?? null;
  if (anchor !== null && !(typeof anchor === "string" && ANCHORS.has(anchor))) {
    throw new Error("meta.json: anchor desconocido");
  }
  const params = m.params;
  if (!Array.isArray(params) || params.some((p) => typeof p !== "string")) {
    throw new Error("meta.json: params debe ser una lista de cadenas");
  }
  const rawSymbols = obj(m.symbols, "meta.json.symbols");
  const symbols: Partial<Record<SpellFxSymbolName, SpellFxSymbol>> = {};
  for (const name of SYMBOL_NAMES) {
    const resolved = resolveSymbol(rawSymbols, name);
    if (resolved !== null) symbols[name] = resolved;
  }

  let adaptedProgram: SpellFxProgram | null = null;
  if (program !== null && program !== undefined) {
    const p = obj(program, "program.json");
    if (p.schema !== 1) throw new Error("program.json: schema no soportado");
    adaptedProgram = p as unknown as SpellFxProgram;
  }

  return {
    gfx,
    cls: cls as SpellFxMeta["cls"],
    anchor: anchor as SpellFxMeta["anchor"],
    params: params as string[],
    symbols,
    program: adaptedProgram,
  };
}
