/**
 * Intérprete simbólico de scripts de frame (sprint 08 T3, README §6.1).
 *
 * El evaluador `avm1/calls.ts` es lineal (ignora saltos). Aquí se decodifica con offsets y se
 * recorren los caminos por `If`/`Jump` (hasta `MAX_PATHS_PER_FRAME`), con una pila simbólica
 * que conoce `_parent.lastAnimation`, `random(n)` y los métodos de `GAC`/`SOMA`. Produce, por
 * camino, la condición (conjunción de átomos) y la lista de efectos en orden.
 */
import { type CallRec, callKey } from "../avm1/calls";
import { type Pushed, pushVals } from "../avm1/iter";
import { opName } from "../avm1/opcodes";
import {
  type CondAtom,
  MAX_PATHS_PER_FRAME,
  type SpecialReason,
} from "./types";

// ---------------------------------------------------------------------------
// Decodificación con offsets
// ---------------------------------------------------------------------------

export interface Op {
  /** offset del opcode dentro del script */
  off: number;
  /** offset de la siguiente acción */
  next: number;
  code: number;
  name: string;
  body: Uint8Array;
  /** código de la función / bloque `With` que sigue a la acción (no se ejecuta en línea) */
  inner?: Uint8Array;
  /** offset absoluto de `inner` */
  innerBase?: number;
}

const EMPTY = new Uint8Array(0);
const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);
const s16 = (d: Uint8Array, p: number): number => {
  const v = u16(d, p);
  return v >= 0x8000 ? v - 0x10000 : v;
};

export function decodeOps(buf: Uint8Array, base = 0): Op[] {
  const ops: Op[] = [];
  let pos = 0;
  while (pos < buf.length) {
    const off = base + pos;
    const code = u8(buf, pos);
    pos += 1;
    if (code === 0) {
      ops.push({ off, next: base + pos, code, name: "End", body: EMPTY });
      break;
    }
    if (code < 0x80) {
      ops.push({
        off,
        next: base + pos,
        code,
        name: opName(code),
        body: EMPTY,
      });
      continue;
    }
    const len = u16(buf, pos);
    const body = buf.subarray(pos + 2, pos + 2 + len);
    pos += 2 + len;
    let skip = 0;
    if (code === 0x9b || code === 0x8e) skip = u16(body, body.length - 2);
    else if (code === 0x94) skip = u16(body, 0);
    const op: Op = {
      off,
      next: base + pos + skip,
      code,
      name: opName(code),
      body,
    };
    if (skip > 0) {
      op.inner = buf.subarray(pos, pos + skip);
      op.innerBase = base + pos;
    }
    ops.push(op);
    pos += skip;
  }
  return ops;
}

/** Constant pool vigente en cada op (el último `ConstantPool` anterior, en orden lineal). */
export function poolsFor(ops: Op[]): string[][] {
  const out: string[][] = [];
  let pool: string[] = [];
  for (const op of ops) {
    if (op.code === 0x88) {
      const n = u16(op.body, 0);
      const parts: string[] = [];
      let q = 2;
      for (let i = 0; i < n && q <= op.body.length; i++) {
        const e = op.body.indexOf(0, q);
        const stop = e < 0 ? op.body.length : e;
        parts.push(
          Buffer.from(
            op.body.buffer,
            op.body.byteOffset + q,
            stop - q,
          ).toString("latin1"),
        );
        q = stop + 1;
      }
      pool = parts.slice(0, n);
    }
    out.push(pool);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Barrido lineal de llamadas con offset (port de `calls()` sobre ops decodificadas)
// ---------------------------------------------------------------------------

type SV = Pushed | SExpr;
type SExpr =
  | { t: "var"; v: SV }
  | { t: "mem"; o: SV; m: SV }
  | { t: "ret"; f: SV }
  | { t: "op"; name: string; args: SV[] };

export interface LinearCall {
  off: number;
  /** misma clave que el censo (`callKey`): `SOMA.playSound`, `GAC.applyAnim`... */
  key: string | null;
  rec: CallRec;
}

const Q: SV = { t: "str", v: "?" };
const BINOPS = new Set([
  "Add2",
  "Subtract",
  "Multiply",
  "Divide",
  "Equals2",
  "Less2",
  "Greater",
  "StrictEquals",
  "Modulo",
  "BitAnd",
  "BitOr",
  "StringAdd",
  "Add",
  "InstanceOf",
]);
const UNOPS = new Set([
  "Not",
  "Increment",
  "Decrement",
  "ToNumber",
  "ToString",
  "TypeOf",
  "ToInteger",
]);
const PASS = new Set(["StoreRegister", "ConstantPool", "Stop", "Play", "End"]);
const isInt = (v: SV): boolean => (v.t === "num" && v.int) || v.t === "bool";
const intVal = (v: SV): number =>
  v.t === "bool" ? (v.v ? 1 : 0) : (v as { v: number }).v;

/** Equivalente a `calls()` de avm1/calls.ts, pero devolviendo el offset de cada llamada. */
export function linearCalls(topOps: Op[]): LinearCall[] {
  const st: SV[] = [];
  const res: LinearCall[] = [];
  const popReq = (): SV => {
    const v = st.pop();
    if (v === undefined) throw new Error("pila vacía");
    return v;
  };
  const scan = (ops: Op[]): void => {
    const pools = poolsFor(ops);
    ops.forEach((op, idx) => {
      const name = op.name;
      if (name === "Push") {
        for (const a of pushVals(op.body, pools[idx] as string[])) st.push(a);
      } else if (name === "GetVariable") {
        st.push({ t: "var", v: st.pop() ?? Q });
      } else if (name === "GetMember") {
        const m = st.pop() ?? Q;
        const o = st.pop() ?? Q;
        st.push({ t: "mem", o, m });
      } else if (
        name === "CallFunction" ||
        name === "CallMethod" ||
        name === "NewObject" ||
        name === "NewMethod"
      ) {
        try {
          let rec: CallRec;
          if (name === "CallMethod" || name === "NewMethod") {
            const m = popReq();
            const o = popReq();
            const n = popReq();
            const a = isInt(n)
              ? Array.from({ length: intVal(n) }, () => popReq())
              : [];
            rec = { op: name, name: { o, m }, args: a };
            st.push({ t: "ret", f: m });
          } else {
            const f = popReq();
            const n = popReq();
            const a = isInt(n)
              ? Array.from({ length: intVal(n) }, () => popReq())
              : [];
            rec = { op: name, name: f, args: a };
            st.push({ t: "ret", f });
          }
          res.push({ off: op.off, key: callKey(rec), rec });
        } catch {
          st.length = 0;
        }
      } else if (name === "SetVariable") {
        try {
          const v = popReq();
          const n = popReq();
          const rec: CallRec = { op: name, name: n, args: [v] };
          res.push({ off: op.off, key: callKey(rec), rec });
        } catch {
          st.length = 0;
        }
      } else if (name === "SetMember") {
        try {
          const v = popReq();
          const m = popReq();
          const o = popReq();
          const rec: CallRec = { op: name, name: { o, m }, args: [v] };
          res.push({ off: op.off, key: callKey(rec), rec });
        } catch {
          st.length = 0;
        }
      } else if (name === "Pop") {
        st.pop();
      } else if (name === "PushDuplicate") {
        const top = st[st.length - 1];
        if (top !== undefined) st.push(top);
      } else if (PASS.has(name)) {
        // no toca la pila
      } else if (BINOPS.has(name)) {
        const b = st.pop() ?? Q;
        const a = st.pop() ?? Q;
        st.push({ t: "op", name, args: [a, b] });
      } else if (UNOPS.has(name)) {
        st.push({ t: "op", name, args: [st.pop() ?? Q] });
      } else if (name === "GotoFrame2") {
        if (st.length > 0) {
          const rec: CallRec = { op: name, name: null, args: [popReq()] };
          res.push({ off: op.off, key: callKey(rec), rec });
        }
      } else if (name === "GoToLabel" || name === "GotoFrame") {
        const rec: CallRec =
          name === "GoToLabel"
            ? {
                op: name,
                name: null,
                args: [
                  {
                    t: "str",
                    v: Buffer.from(
                      op.body.buffer,
                      op.body.byteOffset,
                      Math.max(0, op.body.indexOf(0)),
                    ).toString("latin1"),
                  },
                ],
              }
            : {
                op: name,
                name: null,
                args: [{ t: "num", v: u16(op.body, 0), int: true }],
              };
        res.push({ off: op.off, key: callKey(rec), rec });
      } else if (name === "If") {
        st.pop();
      } else if (name !== "Jump") {
        st.length = 0;
      }
      // como `iterOps`: el código de una función o de un `With` se recorre a continuación
      if (op.inner !== undefined) {
        scan(decodeOps(op.inner, op.innerBase ?? 0));
        if (op.code === 0x9b || op.code === 0x8e) st.length = 0; // EndFunction
      }
    });
  };
  scan(topOps);
  return res;
}

// ---------------------------------------------------------------------------
// Intérprete por caminos
// ---------------------------------------------------------------------------

/** Valor simbólico del intérprete por caminos. */
export type V =
  | { t: "str"; v: string }
  | { t: "num"; v: number }
  | { t: "bool"; v: boolean }
  | { t: "null" }
  | { t: "undef" }
  | { t: "var"; name: string }
  | { t: "this" }
  | { t: "parent" }
  | { t: "mem"; o: V; m: string }
  | { t: "rand"; draw: number; n: number }
  | { t: "randPlus"; draw: number; n: number; k: number }
  | { t: "lastAnim" }
  | { t: "cmp"; op: "==" | "<" | ">"; a: V; b: V }
  | { t: "not"; a: V }
  | { t: "opaque" };

const OPAQUE: V = { t: "opaque" };

export type Effect =
  | { k: "sound"; id: string; off: number }
  | { k: "end"; off: number }
  /**
   * Solo en modo hechizo (sprint 09): `removeMovieClip`. `up` = saltos de `_parent` desde el clip
   * que ejecuta el script (`this` = 0); `null` si el objetivo no es una cadena de `_parent`.
   */
  | { k: "remove"; up: number | null; off: number }
  | { k: "anim"; name: string; off: number }
  | { k: "stop"; off: number }
  | { k: "play"; off: number }
  | {
      k: "goto";
      frame: number;
      label?: string;
      play: boolean;
      span?: number;
      draw?: number;
      off: number;
    }
  | { k: "applyColor"; target: V; zone: V; isMount: V; off: number }
  | {
      k: "applyAccessory";
      target: V;
      slot: V;
      side: V;
      hide: V;
      fix: V;
      off: number;
    }
  | { k: "register"; what: "chevauchor" | "carried"; target: V; off: number }
  | { k: "ignored"; name: string; off: number };

export interface ScriptPath {
  cond: CondAtom[];
  effects: Effect[];
}

export interface ScriptResult {
  paths: ScriptPath[];
  /** offsets de CallMethod/CallFunction alcanzados por algún camino */
  reached: Set<number>;
  reasons: Set<SpecialReason>;
  /** avisos de etiqueta inexistente */
  missingLabels: string[];
  pathLimit: boolean;
}

export interface ScriptCtx {
  /** `_parent.lastAnimation` existe (la línea de tiempo es hija directa del export) */
  parentIsExport: boolean;
  /** etiqueta -> frame (0-based) de la línea de tiempo */
  labels: ReadonlyMap<string, number>;
  /**
   * Perfil de hechizo (sprint 09): `this.end()` es un evento `end`, `x.removeMovieClip()` un
   * evento `remove` y las asignaciones de posición a `cellFrom`/`cellTo` (anclas) no cuentan
   * como `script`.
   */
  spell?: boolean;
}

/** Ancla de posición `_x = _parent.cellFrom.x` / `_y = ...cellTo.y` reconocida en un script. */
export interface AnchorSite {
  param: "cellFrom" | "cellTo";
  axis: "x" | "y";
  /** índices de op [desde, hasta) que ocupa la asignación */
  from: number;
  to: number;
}

/** Tokens normalizados de un script: un token por valor de `Push` y uno por el resto de ops. */
function tokenize(
  ops: readonly Op[],
  pools: readonly string[][],
): { tok: string[]; opAt: number[]; first: boolean[] } {
  const tok: string[] = [];
  const opAt: number[] = [];
  const first: boolean[] = [];
  ops.forEach((op, i) => {
    if (op.name === "Push") {
      let k = 0;
      for (const v of pushVals(op.body, pools[i] as string[])) {
        tok.push(
          v.t === "str"
            ? `s:${v.v}`
            : v.t === "num"
              ? `n:${v.v}`
              : v.t === "reg"
                ? `r:${v.n}`
                : v.t,
        );
        opAt.push(i);
        first.push(k === 0);
        k += 1;
      }
    } else {
      tok.push(op.name);
      opAt.push(i);
      first.push(true);
    }
  });
  return { tok, opAt, first };
}

function anchorPatterns(
  param: string,
  axis: "x" | "y",
): readonly (readonly string[])[] {
  const a = axis === "x" ? "n:0" : "n:1";
  return [
    // _x = _parent.cellFrom.x   (SetProperty)
    [
      "s:",
      a,
      "s:_parent",
      "GetVariable",
      `s:${param}`,
      "GetMember",
      `s:${axis}`,
      "GetMember",
      "SetProperty",
    ],
    // this._x = this._parent.cellFrom.x   (SetMember)
    [
      "s:this",
      "GetVariable",
      `s:_${axis}`,
      "s:this",
      "GetVariable",
      "s:_parent",
      "GetMember",
      `s:${param}`,
      "GetMember",
      `s:${axis}`,
      "GetMember",
      "SetMember",
    ],
  ];
}

/**
 * Asignaciones de posición literales a `cellFrom`/`cellTo` (`_x = _parent.cellFrom.x` y su
 * variante `this._x = ...`). Solo se reconocen las alineadas con ops completas.
 */
export function findAnchors(
  ops: readonly Op[],
  pools: readonly string[][],
): AnchorSite[] {
  const { tok, opAt, first } = tokenize(ops, pools);
  const out: AnchorSite[] = [];
  for (const param of ["cellFrom", "cellTo"] as const) {
    for (const axis of ["x", "y"] as const) {
      for (const pat of anchorPatterns(param, axis)) {
        for (let i = 0; i + pat.length <= tok.length; i++) {
          let ok = true;
          for (let j = 0; j < pat.length; j++) {
            if (tok[i + j] !== pat[j]) {
              ok = false;
              break;
            }
          }
          if (!ok || !first[i]) continue;
          const last = opAt[i + pat.length - 1] as number;
          // el último token debe cerrar su op (SetProperty/SetMember no son Push)
          out.push({ param, axis, from: opAt[i] as number, to: last + 1 });
        }
      }
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

/** Saltos de `_parent` de una expresión simbólica (`this` = 0), o `null`. */
function parentHops(o: V): number | null {
  if (o.t === "this") return 0;
  if (o.t === "parent") return 1;
  if (o.t === "mem" && o.m === "_parent") {
    const inner = parentHops(o.o);
    return inner === null ? null : inner + 1;
  }
  return null;
}

const MAX_STEPS = 4000;

function lit(v: V | Pushed | undefined): V {
  if (!v) return OPAQUE;
  switch (v.t) {
    case "str":
      return { t: "str", v: v.v };
    case "num":
      return { t: "num", v: v.v };
    case "bool":
      return { t: "bool", v: v.v };
    case "null":
      return { t: "null" };
    case "undef":
      return { t: "undef" };
    case "reg":
      return OPAQUE;
    default:
      return v;
  }
}

function isConst(v: V): boolean {
  return (
    v.t === "str" ||
    v.t === "num" ||
    v.t === "bool" ||
    v.t === "null" ||
    v.t === "undef"
  );
}

function constEq(a: V, b: V, strict: boolean): boolean | undefined {
  if (!isConst(a) || !isConst(b)) return undefined;
  if (a.t === b.t) {
    if (a.t === "null" || a.t === "undef") return true;
    return (a as { v: unknown }).v === (b as { v: unknown }).v;
  }
  if (strict) return false;
  const nul = (x: V) => x.t === "null" || x.t === "undef";
  if (nul(a) && nul(b)) return true;
  if (nul(a) || nul(b)) return false;
  const num = (x: V): number =>
    x.t === "num"
      ? x.v
      : x.t === "bool"
        ? x.v
          ? 1
          : 0
        : Number((x as { v: string }).v);
  return num(a) === num(b);
}

interface PathState {
  idx: number;
  stack: V[];
  regs: V[];
  cond: CondAtom[];
  effects: Effect[];
  steps: number;
}

/** Átomo para "`v` es verdadero" (`positive`) o falso; `true`/`false` si es constante. */
function atomOf(v: V, positive: boolean, ctx: ScriptCtx): CondAtom | boolean {
  switch (v.t) {
    case "not":
      return atomOf(v.a, !positive, ctx);
    case "bool":
      return v.v === positive;
    case "num":
      return (v.v !== 0) === positive;
    case "null":
    case "undef":
      return !positive;
    case "cmp": {
      const { a, b } = v;
      if (v.op === "==") {
        const c = constEq(a, b, false);
        if (c !== undefined) return c === positive;
        const pair = (x: V, y: V): CondAtom | boolean | undefined => {
          if (x.t === "lastAnim" && y.t === "str") {
            return {
              k: "lastAnim",
              eq: y.v,
              ...(positive ? {} : { not: true as const }),
            };
          }
          if (x.t === "rand" && y.t === "num") {
            return {
              k: "random",
              draw: x.draw,
              n: x.n,
              op: "==",
              v: y.v,
              ...(positive ? {} : { not: true as const }),
            };
          }
          return undefined;
        };
        const r = pair(a, b) ?? pair(b, a);
        if (r !== undefined) return r;
      } else {
        const rel = (r: V, k: V, op: "<" | ">"): CondAtom | undefined =>
          r.t === "rand" && k.t === "num"
            ? {
                k: "random",
                draw: r.draw,
                n: r.n,
                op,
                v: k.v,
                ...(positive ? {} : { not: true as const }),
              }
            : undefined;
        // `a < b` con la tirada a la izquierda es `<`; a la derecha se invierte
        const flip = (op: "<" | ">"): "<" | ">" => (op === "<" ? ">" : "<");
        const r = rel(a, b, v.op) ?? rel(b, a, flip(v.op));
        if (r) return r;
      }
      break;
    }
    case "rand":
      return {
        k: "random",
        draw: v.draw,
        n: v.n,
        op: "==",
        v: 0,
        ...(positive ? { not: true as const } : {}),
      };
    case "lastAnim": {
      // `if (_parent.lastAnimation)`: opaco (valor desconocido)
      break;
    }
    default:
      break;
  }
  void ctx;
  return { k: "opaque", ...(positive ? {} : { not: true as const }) };
}

function sameAtom(a: CondAtom, b: CondAtom): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Añade un átomo a la conjunción; `null` si contradice a uno ya presente. */
function addAtom(cond: CondAtom[], a: CondAtom): CondAtom[] | null {
  for (const c of cond) {
    if (sameAtom(c, a)) return cond;
    const flipped: CondAtom = { ...a } as CondAtom;
    if (a.not) delete (flipped as { not?: true }).not;
    else (flipped as { not?: true }).not = true;
    if (sameAtom(c, flipped)) return null;
  }
  return [...cond, a];
}

const GAC_METHODS = new Set([
  "applyColor",
  "applyAccessory",
  "applyAnim",
  "applyEnd",
  "registerChevauchor",
  "registerCarried",
  "applyHeadColor",
  "applyBodyColor",
  "applyBottomColor",
]);

function isGac(o: V): boolean {
  if (o.t === "var" && o.name === "GAC") return true;
  // _global.GAC
  return (
    o.t === "mem" && o.m === "GAC" && o.o.t === "var" && o.o.name === "_global"
  );
}

function isSoma(o: V): boolean {
  if (o.t === "var" && o.name === "SOMA") return true;
  return (
    o.t === "mem" && o.m === "SOMA" && o.o.t === "var" && o.o.name === "_global"
  );
}

/** Recorre todos los caminos de un script (README §6.1). */
export function runScript(buf: Uint8Array, ctx: ScriptCtx): ScriptResult {
  const ops = decodeOps(buf);
  const pools = poolsFor(ops);
  const byOff = new Map<number, number>();
  for (const [i, o] of ops.entries()) byOff.set(o.off, i);
  // ordinal de cada RandomNumber (por offset) = número de tirada `draw`
  const drawOf = new Map<number, number>();
  for (const o of ops) if (o.code === 0x30) drawOf.set(o.off, drawOf.size);

  // anclas de posición (hechizos): se saltan sin marcar el script como `script`
  const anchorSkip = new Map<number, number>();
  if (ctx.spell)
    for (const a of findAnchors(ops, pools)) anchorSkip.set(a.from, a.to);

  const result: ScriptResult = {
    paths: [],
    reached: new Set(),
    reasons: new Set(),
    missingLabels: [],
    pathLimit: false,
  };
  const work: PathState[] = [
    { idx: 0, stack: [], regs: [], cond: [], effects: [], steps: 0 },
  ];
  let forks = 0;

  const finish = (s: PathState): void => {
    result.paths.push({ cond: s.cond, effects: s.effects });
  };

  while (work.length > 0) {
    const s = work.pop() as PathState;
    let alive = true;
    const pop = (): V => s.stack.pop() ?? OPAQUE;
    while (alive) {
      const op = ops[s.idx];
      if (op === undefined || op.code === 0) {
        finish(s);
        break;
      }
      s.steps += 1;
      if (s.steps > MAX_STEPS) {
        result.pathLimit = true;
        result.reasons.add("pathLimit");
        finish(s);
        break;
      }
      const skipTo = anchorSkip.get(s.idx);
      if (skipTo !== undefined) {
        s.idx = skipTo;
        continue;
      }
      const goNext = (): void => {
        s.idx += 1;
      };
      const pool = pools[s.idx] as string[];
      switch (op.name) {
        case "Push": {
          for (const a of pushVals(op.body, pool)) {
            if (a.t === "reg") s.stack.push(s.regs[a.n] ?? OPAQUE);
            else s.stack.push(lit(a));
          }
          goNext();
          break;
        }
        case "ConstantPool":
        case "Trace":
          if (op.name === "Trace") pop();
          goNext();
          break;
        case "GetVariable": {
          const n = pop();
          if (n.t !== "str") s.stack.push(OPAQUE);
          else if (n.v === "this") s.stack.push({ t: "this" });
          else if (n.v === "_parent") s.stack.push({ t: "parent" });
          else s.stack.push({ t: "var", name: n.v });
          goNext();
          break;
        }
        case "GetMember": {
          const m = pop();
          const o = pop();
          if (m.t !== "str") s.stack.push(OPAQUE);
          else if (o.t === "parent" && m.v === "lastAnimation") {
            s.stack.push(
              ctx.parentIsExport ? { t: "lastAnim" } : { t: "undef" },
            );
          } else s.stack.push({ t: "mem", o, m: m.v });
          goNext();
          break;
        }
        case "StoreRegister": {
          const r = u8(op.body, 0);
          s.regs[r] = s.stack[s.stack.length - 1] ?? OPAQUE;
          goNext();
          break;
        }
        case "Pop":
          pop();
          goNext();
          break;
        case "PushDuplicate":
          s.stack.push(s.stack[s.stack.length - 1] ?? OPAQUE);
          goNext();
          break;
        case "StackSwap": {
          const a = pop();
          const b = pop();
          s.stack.push(a, b);
          goNext();
          break;
        }
        case "RandomNumber": {
          const n = pop();
          if (n.t === "num")
            s.stack.push({ t: "rand", draw: drawOf.get(op.off) ?? 0, n: n.v });
          else {
            s.stack.push(OPAQUE);
            result.reasons.add("opaqueCondition");
          }
          goNext();
          break;
        }
        case "Add2": {
          const b = pop();
          const a = pop();
          if (a.t === "num" && b.t === "num")
            s.stack.push({ t: "num", v: a.v + b.v });
          else if (a.t === "rand" && b.t === "num")
            s.stack.push({ t: "randPlus", draw: a.draw, n: a.n, k: b.v });
          else if (a.t === "num" && b.t === "rand")
            s.stack.push({ t: "randPlus", draw: b.draw, n: b.n, k: a.v });
          else s.stack.push(OPAQUE);
          goNext();
          break;
        }
        case "Subtract":
        case "Multiply":
        case "Divide":
        case "Modulo": {
          const b = pop();
          const a = pop();
          if (a.t === "num" && b.t === "num") {
            const v =
              op.name === "Subtract"
                ? a.v - b.v
                : op.name === "Multiply"
                  ? a.v * b.v
                  : op.name === "Divide"
                    ? a.v / b.v
                    : a.v % b.v;
            s.stack.push({ t: "num", v });
          } else s.stack.push(OPAQUE);
          goNext();
          break;
        }
        case "Equals2":
        case "StrictEquals": {
          const b = pop();
          const a = pop();
          const c = constEq(a, b, op.name === "StrictEquals");
          if (c !== undefined) s.stack.push({ t: "bool", v: c });
          else s.stack.push({ t: "cmp", op: "==", a, b });
          goNext();
          break;
        }
        case "Less2":
        case "Greater": {
          const b = pop();
          const a = pop();
          if (a.t === "num" && b.t === "num")
            s.stack.push({
              t: "bool",
              v: op.name === "Less2" ? a.v < b.v : a.v > b.v,
            });
          else
            s.stack.push({
              t: "cmp",
              op: op.name === "Less2" ? "<" : ">",
              a,
              b,
            });
          goNext();
          break;
        }
        case "Not": {
          const a = pop();
          s.stack.push(
            a.t === "bool" ? { t: "bool", v: !a.v } : { t: "not", a },
          );
          goNext();
          break;
        }
        case "Increment":
        case "Decrement":
        case "ToNumber":
        case "ToString":
        case "ToInteger":
        case "TypeOf": {
          const a = pop();
          if (a.t === "num" && op.name === "Increment")
            s.stack.push({ t: "num", v: a.v + 1 });
          else if (a.t === "num" && op.name === "Decrement")
            s.stack.push({ t: "num", v: a.v - 1 });
          else if (a.t === "num" && op.name === "ToNumber") s.stack.push(a);
          else s.stack.push(OPAQUE);
          goNext();
          break;
        }
        case "BitAnd":
        case "BitOr":
        case "StringAdd":
        case "Add":
        case "InstanceOf":
        case "BitXor": {
          pop();
          pop();
          s.stack.push(OPAQUE);
          goNext();
          break;
        }
        case "Stop":
          s.effects.push({ k: "stop", off: op.off });
          goNext();
          break;
        case "Play":
          s.effects.push({ k: "play", off: op.off });
          goNext();
          break;
        case "GoToLabel": {
          const e = op.body.indexOf(0);
          const label = Buffer.from(
            op.body.buffer,
            op.body.byteOffset,
            e < 0 ? op.body.length : e,
          ).toString("latin1");
          const next = ops[s.idx + 1];
          const play = next?.code === 0x06;
          const frame = ctx.labels.get(label);
          if (frame === undefined) {
            result.missingLabels.push(label);
          } else {
            s.effects.push({ k: "goto", frame, label, play, off: op.off });
          }
          s.idx += play ? 2 : 1;
          break;
        }
        case "GotoFrame": {
          const next = ops[s.idx + 1];
          const play = next?.code === 0x06;
          s.effects.push({
            k: "goto",
            frame: u16(op.body, 0),
            play,
            off: op.off,
          });
          s.idx += play ? 2 : 1;
          break;
        }
        case "GotoFrame2": {
          const flags = u8(op.body, 0);
          const play = (flags & 1) !== 0;
          const target = pop();
          if (target.t === "num") {
            s.effects.push({
              k: "goto",
              frame: Math.max(0, target.v - 1),
              play,
              off: op.off,
            });
          } else if (target.t === "str") {
            const frame = ctx.labels.get(target.v);
            if (frame === undefined) result.missingLabels.push(target.v);
            else
              s.effects.push({
                k: "goto",
                frame,
                label: target.v,
                play,
                off: op.off,
              });
          } else if (target.t === "randPlus") {
            s.effects.push({
              k: "goto",
              frame: Math.max(0, target.k - 1),
              span: target.n,
              draw: target.draw,
              play,
              off: op.off,
            });
          } else if (target.t === "rand") {
            s.effects.push({
              k: "goto",
              frame: 0,
              span: target.n,
              draw: target.draw,
              play,
              off: op.off,
            });
          } else {
            result.reasons.add("computedGoto");
          }
          goNext();
          break;
        }
        case "CallMethod": {
          const m = pop();
          const o = pop();
          const nArg = pop();
          const n = nArg.t === "num" ? nArg.v : 0;
          const args: V[] = [];
          for (let i = 0; i < n; i++) args.push(pop());
          result.reached.add(op.off);
          s.stack.push(OPAQUE);
          callMethod(s, op.off, o, m, args, result, ctx);
          goNext();
          break;
        }
        case "CallFunction": {
          const f = pop();
          const nArg = pop();
          const n = nArg.t === "num" ? nArg.v : 0;
          for (let i = 0; i < n; i++) pop();
          result.reached.add(op.off);
          s.stack.push(OPAQUE);
          if (f.t === "str" && f.v === "random") result.reasons.add("script");
          else result.reasons.add("script");
          goNext();
          break;
        }
        case "SetMember": {
          pop();
          pop();
          pop();
          result.reasons.add("script");
          goNext();
          break;
        }
        case "SetVariable": {
          pop();
          pop();
          result.reasons.add("script");
          goNext();
          break;
        }
        case "SetProperty": {
          pop();
          pop();
          pop();
          result.reasons.add("script");
          goNext();
          break;
        }
        case "GetProperty": {
          pop();
          pop();
          s.stack.push(OPAQUE);
          result.reasons.add("script");
          goNext();
          break;
        }
        case "DefineFunction":
        case "DefineFunction2":
        case "With":
          result.reasons.add("script");
          goNext();
          break;
        case "DefineLocal": {
          pop();
          pop();
          result.reasons.add("script");
          goNext();
          break;
        }
        case "DefineLocal2": {
          pop();
          result.reasons.add("script");
          goNext();
          break;
        }
        case "Jump": {
          const target = op.next + s16(op.body, 0);
          const t = byOff.get(target);
          if (t === undefined) {
            finish(s);
            alive = false;
          } else s.idx = t;
          break;
        }
        case "If": {
          const c = pop();
          const target = op.next + s16(op.body, 0);
          const t = byOff.get(target);
          const fallIdx = s.idx + 1;
          const takeAtom = atomOf(c, true, ctx);
          const skipAtom = atomOf(c, false, ctx);
          const branches: {
            idx: number | undefined;
            atom: CondAtom | boolean;
          }[] = [
            { idx: t, atom: takeAtom },
            { idx: fallIdx, atom: skipAtom },
          ];
          const live = branches.filter((b) => b.atom !== false);
          const spawn = (b: {
            idx: number | undefined;
            atom: CondAtom | boolean;
          }): PathState | null => {
            let cond = s.cond;
            if (typeof b.atom === "object") {
              const added = addAtom(cond, b.atom);
              if (added === null) return null;
              cond = added;
              if (b.atom.k === "opaque") result.reasons.add("opaqueCondition");
            }
            return {
              idx: b.idx ?? ops.length,
              stack: [...s.stack],
              regs: [...s.regs],
              cond,
              effects: [...s.effects],
              steps: s.steps,
            };
          };
          const children = live
            .map(spawn)
            .filter((x): x is PathState => x !== null);
          if (children.length > 1) {
            forks += children.length - 1;
            if (forks + 1 > MAX_PATHS_PER_FRAME) {
              result.pathLimit = true;
              result.reasons.add("pathLimit");
              // se conserva solo la primera rama
              children.length = 1;
            }
          }
          // el primer hijo continúa en este bucle; el resto va a la cola
          for (let i = children.length - 1; i >= 1; i--)
            work.push(children[i] as PathState);
          const first = children[0];
          if (!first) {
            alive = false;
          } else {
            s.idx = first.idx;
            s.stack = first.stack;
            s.regs = first.regs;
            s.cond = first.cond;
            s.effects = first.effects;
          }
          break;
        }
        default:
          // opcode no reconocido: el resto del camino no es fiable
          result.reasons.add("script");
          finish(s);
          alive = false;
          break;
      }
    }
  }
  return result;
}

function strOf(v: V | undefined): string | undefined {
  return v?.t === "str" ? v.v : undefined;
}

function callMethod(
  s: PathState,
  off: number,
  o: V,
  m: V,
  args: V[],
  result: ScriptResult,
  ctx: ScriptCtx,
): void {
  const name = strOf(m);
  if (name === undefined) {
    result.reasons.add("script");
    return;
  }
  if (ctx.spell) {
    // sprint 09: `this.end()` avisa del impacto; `x.removeMovieClip()` borra un clip
    if (name === "end" && o.t === "this") {
      s.effects.push({ k: "end", off });
      return;
    }
    if (name === "removeMovieClip") {
      s.effects.push({ k: "remove", up: parentHops(o), off });
      return;
    }
  }
  if (isSoma(o) && name === "playSound") {
    const id = strOf(args[0]);
    if (id === undefined) result.reasons.add("nonLiteralSound");
    else s.effects.push({ k: "sound", id, off });
    return;
  }
  if (isGac(o) && GAC_METHODS.has(name)) {
    switch (name) {
      case "applyEnd":
        s.effects.push({ k: "end", off });
        return;
      case "applyAnim": {
        const a = strOf(args[1]);
        if (a === undefined) result.reasons.add("script");
        else s.effects.push({ k: "anim", name: a.toLowerCase(), off });
        return;
      }
      case "applyColor":
        s.effects.push({
          k: "applyColor",
          target: args[0] ?? OPAQUE,
          zone: args[1] ?? OPAQUE,
          isMount: args[2] ?? { t: "undef" },
          off,
        });
        return;
      case "applyAccessory":
        s.effects.push({
          k: "applyAccessory",
          target: args[0] ?? OPAQUE,
          slot: args[1] ?? OPAQUE,
          side: args[2] ?? OPAQUE,
          hide: args[3] ?? { t: "undef" },
          fix: args[4] ?? { t: "undef" },
          off,
        });
        return;
      case "registerChevauchor":
        s.effects.push({
          k: "register",
          what: "chevauchor",
          target: args[0] ?? OPAQUE,
          off,
        });
        return;
      case "registerCarried":
        s.effects.push({
          k: "register",
          what: "carried",
          target: args[0] ?? OPAQUE,
          off,
        });
        return;
      default:
        s.effects.push({ k: "ignored", name, off });
        return;
    }
  }
  // `cColors.applyColor`: la variable no existe en el cliente (no hace nada)
  if (o.t === "var" && o.name === "cColors") {
    s.effects.push({ k: "ignored", name: `cColors.${name}`, off });
    return;
  }
  result.reasons.add("script");
}
