import { pushVals } from "./iter";

/**
 * Intérprete AVM1 acotado para métodos de clase (sprint 28, T4).
 *
 * El evaluador del sprint 06 (`eval.ts`) solo ejecuta código en línea recta de los SWF de datos.
 * Los catálogos de Demonis dentro de `loader.swf` no son datos sino métodos de una clase AS2
 * (`dofus.utils.DofusTranslator`, `dofus.graphics.gapi.ui.Banner`) con ramas, bucles y llamadas
 * entre métodos. Este intérprete ejecuta esos métodos sin Flash, de forma determinista y con
 * límites: recoge los `DefineFunction2` asignados al prototipo en el bloque de nivel superior y
 * ejecuta uno con `this` = un objeto que solo conoce esos métodos y los enlaces que se le pasen
 * (`natives`). Cualquier operación o llamada que no esté modelada lanza un error: el llamante
 * decide si descarta el resultado, nunca se inventa un valor.
 *
 * Modelo de valores: `undefined`, `null`, número, texto, booleano, listas JS, objetos JS con
 * prototipo nulo y dos marcas (`THIS`, `MATH`).
 */

export type AsValue =
  | undefined
  | null
  | number
  | string
  | boolean
  | AsValue[]
  | AsObject
  | Marker;

export interface AsObject {
  [k: string]: AsValue;
}

interface Marker {
  readonly __marker: "this" | "math";
}

const THIS: Marker = Object.freeze({ __marker: "this" as const });
const MATH: Marker = Object.freeze({ __marker: "math" as const });

const isMarker = (v: AsValue): v is Marker =>
  typeof v === "object" && v !== null && !Array.isArray(v) && "__marker" in v;

const isObj = (v: AsValue): v is AsObject =>
  typeof v === "object" && v !== null && !Array.isArray(v) && !isMarker(v);

export const newObject = (): AsObject => Object.create(null) as AsObject;

export interface Avm1Method {
  name: string;
  /** registro (0 = variable local con ese nombre) de cada parámetro */
  params: { reg: number; name: string }[];
  registerCount: number;
  /** flags de DefineFunction2 en el orden de bits de la especificación (byte 0 y byte 1) */
  flags0: number;
  flags1: number;
  body: Uint8Array;
  /** ConstantPool vigente al definir la función */
  pool: string[];
}

export type NativeFn = (args: AsValue[]) => AsValue;

export interface InterpOptions {
  /** métodos de `this` que no salen del SWF (por ejemplo `getValueFromSOXtra`) */
  natives?: Record<string, NativeFn>;
  /** tope de instrucciones por llamada de nivel superior */
  maxSteps?: number;
  /** tope de anidamiento de llamadas entre métodos */
  maxDepth?: number;
}

const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);
const i16 = (d: Uint8Array, p: number): number => {
  const v = u16(d, p);
  return v >= 0x8000 ? v - 0x10000 : v;
};

function cstrUtf8(d: Uint8Array, p: number): [string, number] {
  const e = d.indexOf(0, p);
  const stop = e < 0 ? d.length : e;
  return [
    Buffer.from(d.buffer, d.byteOffset + p, stop - p).toString("utf8"),
    stop + 1,
  ];
}

function readPool(p: Uint8Array): string[] {
  const n = u16(p, 0);
  const out: string[] = [];
  let q = 2;
  for (let i = 0; i < n && q <= p.length; i++) {
    const [s, nq] = cstrUtf8(p, q);
    out.push(s);
    q = nq;
  }
  return out;
}

interface Op {
  off: number;
  /** offset de la instrucción siguiente */
  next: number;
  code: number;
  p: Uint8Array;
}

/** Decodifica un cuerpo en instrucciones con su offset (los saltos son relativos a `next`). */
function decode(buf: Uint8Array): { ops: Op[]; at: Map<number, number> } {
  const ops: Op[] = [];
  const at = new Map<number, number>();
  let pos = 0;
  while (pos < buf.length) {
    const off = pos;
    const code = u8(buf, pos);
    pos += 1;
    let p: Uint8Array = new Uint8Array(0);
    if (code >= 0x80) {
      const l = u16(buf, pos);
      p = buf.subarray(pos + 2, pos + 2 + l);
      pos += 2 + l;
    }
    if (code === 0x8e || code === 0x9b) {
      // función anidada: el cuerpo va a continuación; se salta entero
      const size = defineSize(code, p);
      pos += size;
    }
    at.set(off, ops.length);
    ops.push({ off, next: pos, code, p });
    if (code === 0) break;
  }
  at.set(pos, ops.length);
  return { ops, at };
}

function defineSize(code: number, p: Uint8Array): number {
  let q = cstrUtf8(p, 0)[1];
  const n = u16(p, q);
  q += 2;
  if (code === 0x8e) {
    q += 3;
    for (let i = 0; i < n; i++) q = cstrUtf8(p, q + 1)[1];
  } else {
    for (let i = 0; i < n; i++) q = cstrUtf8(p, q)[1];
  }
  return u16(p, q);
}

function parseDefine2(
  p: Uint8Array,
  body: Uint8Array,
  pool: string[],
): Avm1Method {
  const [name, q0] = cstrUtf8(p, 0);
  let q = q0;
  const n = u16(p, q);
  q += 2;
  const registerCount = u8(p, q);
  const flags0 = u8(p, q + 1);
  const flags1 = u8(p, q + 2);
  q += 3;
  const params: { reg: number; name: string }[] = [];
  for (let i = 0; i < n; i++) {
    const reg = u8(p, q);
    const [s, nq] = cstrUtf8(p, q + 1);
    params.push({ reg, name: s });
    q = nq;
  }
  return { name, params, registerCount, flags0, flags1, body, pool };
}

/**
 * Recoge los métodos de un bloque de clase AS2: cada `DefineFunction2` anónimo de nivel superior
 * toma el nombre del último texto apilado antes (`Push r:2, 'nombre'` y luego `SetMember`).
 * Si un nombre se repite gana el último, como en AS2.
 */
export function collectMethods(block: Uint8Array): Map<string, Avm1Method> {
  const out = new Map<string, Avm1Method>();
  let pool: string[] = [];
  let lastString: string | null = null;
  let pos = 0;
  while (pos < block.length) {
    const code = u8(block, pos);
    pos += 1;
    if (code === 0) break;
    let p: Uint8Array = new Uint8Array(0);
    if (code >= 0x80) {
      const l = u16(block, pos);
      p = block.subarray(pos + 2, pos + 2 + l);
      pos += 2 + l;
    }
    if (code === 0x88) {
      pool = readPool(p);
      lastString = null;
    } else if (code === 0x96) {
      for (const v of pushVals(p, pool, "utf8")) {
        lastString = v.t === "str" ? v.v : null;
      }
    } else if (code === 0x8e || code === 0x9b) {
      const size = defineSize(code, p);
      const body = block.subarray(pos, pos + size);
      pos += size;
      if (code === 0x8e) {
        const m = parseDefine2(p, body, pool);
        const name = m.name !== "" ? m.name : lastString;
        if (name !== null) out.set(name, { ...m, name });
      }
      lastString = null;
    } else {
      lastString = null;
    }
  }
  return out;
}

class AsError extends Error {}

function toNumber(v: AsValue): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "") return Number.NaN;
    const n = Number(t);
    return n;
  }
  return Number.NaN;
}

function toStr(v: AsValue): string {
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "NaN";
    return String(v);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return v.map(toStr).join(",");
  return "[object Object]";
}

function truthy(v: AsValue): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0 && !Number.isNaN(v);
  if (typeof v === "string") return v !== "";
  return true;
}

function looseEq(a: AsValue, b: AsValue): boolean {
  const nil = (x: AsValue) => x === undefined || x === null;
  if (nil(a) || nil(b)) return nil(a) && nil(b);
  if (typeof a === typeof b) return a === b;
  if (typeof a === "object" || typeof b === "object") return a === b;
  return toNumber(a) === toNumber(b);
}

function less(a: AsValue, b: AsValue): AsValue {
  if (typeof a === "string" && typeof b === "string") return a < b;
  const x = toNumber(a);
  const y = toNumber(b);
  if (Number.isNaN(x) || Number.isNaN(y)) return undefined;
  return x < y;
}

function add2(a: AsValue, b: AsValue): AsValue {
  if (typeof a === "string" || typeof b === "string") {
    return toStr(a) + toStr(b);
  }
  return toNumber(a) + toNumber(b);
}

function getMember(o: AsValue, k: AsValue): AsValue {
  const key = toStr(k);
  if (typeof o === "string") {
    if (key === "length") return o.length;
    throw new AsError(`miembro de texto no modelado: ${key}`);
  }
  if (Array.isArray(o)) {
    if (key === "length") return o.length;
    const i = Number(key);
    if (Number.isInteger(i)) return o[i];
    throw new AsError(`miembro de lista no modelado: ${key}`);
  }
  if (isObj(o)) return o[key];
  if (o === MATH) {
    if (key === "PI") return Math.PI;
  }
  throw new AsError(`GetMember sobre ${toStr(o as AsValue)}.${key}`);
}

function setMember(o: AsValue, k: AsValue, v: AsValue): void {
  const key = toStr(k);
  if (Array.isArray(o)) {
    if (key === "length") {
      o.length = toNumber(v);
      return;
    }
    const i = Number(key);
    if (Number.isInteger(i) && i >= 0) {
      o[i] = v;
      return;
    }
    throw new AsError(`SetMember de lista no modelado: ${key}`);
  }
  if (isObj(o)) {
    o[key] = v;
    return;
  }
  throw new AsError(`SetMember sobre ${toStr(o as AsValue)}.${key}`);
}

function callBuiltin(o: AsValue, name: string, args: AsValue[]): AsValue {
  const a = (i: number) => args[i];
  if (o === MATH) {
    const n = args.map(toNumber);
    switch (name) {
      case "floor":
        return Math.floor(n[0] ?? Number.NaN);
      case "ceil":
        return Math.ceil(n[0] ?? Number.NaN);
      case "round":
        return Math.round(n[0] ?? Number.NaN);
      case "abs":
        return Math.abs(n[0] ?? Number.NaN);
      case "min":
        return Math.min(...n);
      case "max":
        return Math.max(...n);
      case "pow":
        return (n[0] ?? Number.NaN) ** (n[1] ?? Number.NaN);
    }
  } else if (typeof o === "string") {
    switch (name) {
      case "substr": {
        const start = toNumber(a(0));
        const len = a(1) === undefined ? undefined : toNumber(a(1));
        const s = start < 0 ? Math.max(0, o.length + start) : start;
        return len === undefined ? o.slice(s) : o.slice(s, s + len);
      }
      case "substring":
        return o.substring(
          toNumber(a(0)),
          a(1) === undefined ? undefined : toNumber(a(1)),
        );
      case "slice":
        return o.slice(
          toNumber(a(0)),
          a(1) === undefined ? undefined : toNumber(a(1)),
        );
      case "split":
        return a(0) === undefined ? [o] : o.split(toStr(a(0)));
      case "indexOf":
        return o.indexOf(
          toStr(a(0)),
          a(1) === undefined ? undefined : toNumber(a(1)),
        );
      case "lastIndexOf":
        return o.lastIndexOf(toStr(a(0)));
      case "charAt":
        return o.charAt(toNumber(a(0)));
      case "charCodeAt":
        return o.charCodeAt(toNumber(a(0)));
      case "toUpperCase":
        return o.toUpperCase();
      case "toLowerCase":
        return o.toLowerCase();
      case "toString":
        return o;
    }
  } else if (Array.isArray(o)) {
    switch (name) {
      case "push":
        o.push(...args);
        return o.length;
      case "pop":
        return o.pop();
      case "shift":
        return o.shift();
      case "unshift":
        o.unshift(...args);
        return o.length;
      case "join":
        return o.map(toStr).join(a(0) === undefined ? "," : toStr(a(0)));
      case "concat": {
        const out = [...o];
        for (const x of args) {
          if (Array.isArray(x)) out.push(...x);
          else out.push(x);
        }
        return out;
      }
      case "slice":
        return o.slice(
          a(0) === undefined ? 0 : toNumber(a(0)),
          a(1) === undefined ? undefined : toNumber(a(1)),
        );
    }
  }
  throw new AsError(`método no modelado: ${toStr(o as AsValue)}.${name}`);
}

function callGlobal(name: string, args: AsValue[]): AsValue {
  switch (name) {
    case "Number":
      return toNumber(args[0]);
    case "String":
      return toStr(args[0]);
    case "Boolean":
      return truthy(args[0]);
    case "parseInt": {
      const n = Number.parseInt(
        toStr(args[0]),
        args[1] === undefined ? 10 : toNumber(args[1]),
      );
      return n;
    }
    case "parseFloat":
      return Number.parseFloat(toStr(args[0]));
    case "isNaN":
      return Number.isNaN(toNumber(args[0]));
  }
  throw new AsError(`función global no modelada: ${name}`);
}

function construct(name: string, args: AsValue[]): AsValue {
  if (name === "Array") {
    if (args.length === 1 && typeof args[0] === "number") {
      return new Array<AsValue>(args[0]).fill(undefined);
    }
    return [...args];
  }
  if (name === "Object") return newObject();
  throw new AsError(`new ${name} no modelado`);
}

/** Ejecuta métodos de una clase recogida con `collectMethods`. */
export class ClassInterpreter {
  private readonly decoded = new Map<
    string,
    { ops: Op[]; at: Map<number, number> }
  >();
  private steps = 0;
  private depth = 0;
  private readonly maxSteps: number;
  private readonly maxDepth: number;
  private readonly natives: Record<string, NativeFn>;

  constructor(
    private readonly methods: Map<string, Avm1Method>,
    opts: InterpOptions = {},
  ) {
    this.maxSteps = opts.maxSteps ?? 5_000_000;
    this.maxDepth = opts.maxDepth ?? 64;
    this.natives = opts.natives ?? {};
  }

  has(name: string): boolean {
    return this.methods.has(name) || name in this.natives;
  }

  /** Llama a `this.<name>(...args)`; lanza si el método toca algo no modelado. */
  call(name: string, args: AsValue[] = []): AsValue {
    this.steps = 0;
    this.depth = 0;
    return this.invoke(name, args);
  }

  private invoke(name: string, args: AsValue[]): AsValue {
    const native = this.natives[name];
    if (native) return native(args);
    const m = this.methods.get(name);
    if (!m) throw new AsError(`método inexistente: this.${name}`);
    if (++this.depth > this.maxDepth) {
      throw new AsError("anidamiento de llamadas excesivo");
    }
    try {
      return this.run(m, args);
    } finally {
      this.depth--;
    }
  }

  private run(m: Avm1Method, args: AsValue[]): AsValue {
    let code = this.decoded.get(m.name);
    if (!code) {
      code = decode(m.body);
      this.decoded.set(m.name, code);
    }
    const { ops, at } = code;
    const regs: AsValue[] = new Array(Math.max(4, m.registerCount + 1)).fill(
      undefined,
    );
    const locals = new Map<string, AsValue>();
    // precarga de DefineFunction2: this, arguments, super, _root, _parent, _global
    let r = 1;
    const f0 = m.flags0;
    if (f0 & 0x01) regs[r++] = THIS;
    if (f0 & 0x04) regs[r++] = [...args];
    if (f0 & 0x10) throw new AsError("super no modelado");
    if (f0 & 0x40) throw new AsError("_root no modelado");
    if (f0 & 0x80) throw new AsError("_parent no modelado");
    if (m.flags1 & 0x01) throw new AsError("_global no modelado");
    m.params.forEach((p, i) => {
      if (p.reg !== 0) regs[p.reg] = args[i];
      else locals.set(p.name, args[i]);
    });
    let pool = m.pool;
    const st: AsValue[] = [];
    const pop = (): AsValue => (st.length > 0 ? st.pop() : undefined);
    let i = 0;
    while (i < ops.length) {
      if (++this.steps > this.maxSteps) {
        throw new AsError("demasiadas instrucciones");
      }
      const op = ops[i] as Op;
      i++;
      const jump = (): void => {
        const target = op.next + i16(op.p, 0);
        const k = at.get(target);
        if (k === undefined) throw new AsError(`salto a ${target}`);
        i = k;
      };
      switch (op.code) {
        case 0x00:
          return undefined;
        case 0x88:
          pool = readPool(op.p);
          break;
        case 0x96:
          for (const v of pushVals(op.p, pool, "utf8")) {
            switch (v.t) {
              case "str":
                st.push(v.v);
                break;
              case "num":
                st.push(v.v);
                break;
              case "bool":
                st.push(v.v);
                break;
              case "null":
                st.push(null);
                break;
              case "undef":
                st.push(undefined);
                break;
              case "reg":
                st.push(regs[v.n]);
                break;
            }
          }
          break;
        case 0x17:
          pop();
          break;
        case 0x4c: {
          const t = st[st.length - 1];
          st.push(t);
          break;
        }
        case 0x4d: {
          const a = pop();
          const b = pop();
          st.push(a, b);
          break;
        }
        case 0x87:
          regs[u8(op.p, 0)] = st[st.length - 1];
          break;
        case 0x1c: {
          const n = toStr(pop());
          if (locals.has(n)) st.push(locals.get(n));
          else if (n === "Math") st.push(MATH);
          else if (n === "undefined") st.push(undefined);
          else throw new AsError(`GetVariable no modelado: ${n}`);
          break;
        }
        case 0x1d: {
          const v = pop();
          locals.set(toStr(pop()), v);
          break;
        }
        case 0x3c: {
          const v = pop();
          locals.set(toStr(pop()), v);
          break;
        }
        case 0x41:
          locals.set(toStr(pop()), undefined);
          break;
        case 0x4e: {
          const k = pop();
          const o = pop();
          st.push(getMember(o, k));
          break;
        }
        case 0x4f: {
          const v = pop();
          const k = pop();
          setMember(pop(), k, v);
          break;
        }
        case 0x52: {
          const name = pop();
          const o = pop();
          const n = toNumber(pop());
          const a: AsValue[] = [];
          for (let k = 0; k < n; k++) a.push(pop());
          if (name === undefined || name === "") {
            throw new AsError("llamada a función anónima no modelada");
          }
          const nm = toStr(name);
          if (o === THIS) st.push(this.invoke(nm, a));
          else st.push(callBuiltin(o, nm, a));
          break;
        }
        case 0x3d: {
          const name = toStr(pop());
          const n = toNumber(pop());
          const a: AsValue[] = [];
          for (let k = 0; k < n; k++) a.push(pop());
          st.push(callGlobal(name, a));
          break;
        }
        case 0x40: {
          const name = toStr(pop());
          const n = toNumber(pop());
          const a: AsValue[] = [];
          for (let k = 0; k < n; k++) a.push(pop());
          st.push(construct(name, a));
          break;
        }
        case 0x42: {
          const n = toNumber(pop());
          const a: AsValue[] = [];
          for (let k = 0; k < n; k++) a.push(pop());
          st.push(a);
          break;
        }
        case 0x43: {
          const n = toNumber(pop());
          const o = newObject();
          for (let k = 0; k < n; k++) {
            const v = pop();
            o[toStr(pop())] = v;
          }
          st.push(o);
          break;
        }
        case 0x3e:
          return pop();
        case 0x99:
          jump();
          break;
        case 0x9d:
          if (truthy(pop())) jump();
          break;
        case 0x12:
          st.push(!truthy(pop()));
          break;
        case 0x47: {
          const b = pop();
          st.push(add2(pop(), b));
          break;
        }
        case 0x21: {
          const b = pop();
          st.push(toStr(pop()) + toStr(b));
          break;
        }
        case 0x0a: {
          const b = toNumber(pop());
          st.push(toNumber(pop()) + b);
          break;
        }
        case 0x0b: {
          const b = toNumber(pop());
          st.push(toNumber(pop()) - b);
          break;
        }
        case 0x0c: {
          const b = toNumber(pop());
          st.push(toNumber(pop()) * b);
          break;
        }
        case 0x0d: {
          const b = toNumber(pop());
          st.push(toNumber(pop()) / b);
          break;
        }
        case 0x3f: {
          const b = toNumber(pop());
          st.push(toNumber(pop()) % b);
          break;
        }
        case 0x48: {
          const b = pop();
          st.push(less(pop(), b));
          break;
        }
        case 0x67: {
          const b = pop();
          st.push(less(b, pop()));
          break;
        }
        case 0x49: {
          const b = pop();
          st.push(looseEq(pop(), b));
          break;
        }
        case 0x66: {
          const b = pop();
          st.push(pop() === b);
          break;
        }
        case 0x4a:
          st.push(toNumber(pop()));
          break;
        case 0x4b:
          st.push(toStr(pop()));
          break;
        case 0x18:
          st.push(Math.trunc(toNumber(pop())));
          break;
        case 0x50:
          st.push(toNumber(pop()) + 1);
          break;
        case 0x51:
          st.push(toNumber(pop()) - 1);
          break;
        case 0x44: {
          const v = pop();
          st.push(
            v === undefined
              ? "undefined"
              : v === null
                ? "null"
                : typeof v === "object"
                  ? "object"
                  : typeof v,
          );
          break;
        }
        default:
          throw new AsError(
            `instrucción no modelada 0x${op.code.toString(16)} en ${m.name}`,
          );
      }
    }
    return undefined;
  }
}
