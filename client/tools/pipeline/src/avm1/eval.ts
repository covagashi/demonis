import type { SwfFile } from "../swf/types";
import { allActions } from "./calls";
import { pushVals } from "./iter";

/**
 * Evaluador AVM1 de datos: ejecuta los DoAction de la raíz y los DoInitAction de un
 * SWF de datos (idiomas, mapas) y devuelve las variables globales que define.
 * Port de `reference/py/avm1eval.py`. Solo existe código en línea recta.
 *
 * Representación: objetos JS con prototipo nulo (una clave `__proto__` o
 * `constructor` es una clave más), listas JS, texto, números, booleanos y `null`
 * (que cubre también `undefined` de AS).
 */

export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [k: string]: Json };

export interface EvalResult {
  globals: Record<string, Json>;
  stats: Record<string, number>;
}

type Dict = Record<string, Json>;

const newDict = (): Dict => Object.create(null) as Dict;

const EXTERNAL_NAMES = new Set([
  "_parent",
  "_root",
  "this",
  "System",
  "_global",
]);

const u16 = (d: Uint8Array, p: number): number =>
  (d[p] ?? 0) | ((d[p + 1] ?? 0) << 8);

const isDict = (v: Json): v is Dict =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** truthiness de Python: [] y {} son falsos, NaN es verdadero */
function truthy(v: Json): boolean {
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v.length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return Object.keys(v).length > 0;
}

/** str(v) de Python para los valores que pueden aparecer en una concatenación */
function pyStr(v: Json): string {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return v;
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "nan";
    if (!Number.isFinite(v)) return v > 0 ? "inf" : "-inf";
    return Number.isInteger(v) ? String(Math.trunc(v)) : String(v);
  }
  return JSON.stringify(v);
}

/** int(v) de Python; lanza si no es convertible */
function pyInt(v: Json): number {
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`int(${v})`);
    return Math.trunc(v);
  }
  if (typeof v === "string" && /^\s*[+-]?\d+\s*$/.test(v)) {
    return Number.parseInt(v, 10);
  }
  throw new Error(`int(${pyStr(v)})`);
}

/** operando de `a or 0` en una resta, producto o incremento */
function arith(v: Json): number {
  const x = truthy(v) ? v : 0;
  if (typeof x === "number") return x;
  if (x === true) return 1;
  throw new Error(`operando no numérico: ${pyStr(v)}`);
}

/** clave de miembro: un número entero (3.0) se normaliza a "3" */
function memberKey(m: Json): string {
  if (typeof m === "string") return m;
  if (typeof m === "number" && Number.isInteger(m)) {
    return String(Math.trunc(m));
  }
  return pyStr(m);
}

function add(a: Json, b: Json): Json {
  const na = typeof a === "number" || typeof a === "boolean";
  const nb = typeof b === "number" || typeof b === "boolean";
  if (na && nb) return Number(a) + Number(b);
  if (typeof a === "string" && typeof b === "string") return a + b;
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  return pyStr(a) + pyStr(b);
}

/** Ejecuta un bloque de acciones sobre `glob`. */
function runBlock(
  buf: Uint8Array,
  glob: Dict,
  stats: Record<string, number>,
  enc: BufferEncoding,
  thisIsGlobals = false,
): void {
  const bump = (k: string) => {
    stats[k] = (stats[k] ?? 0) + 1;
  };
  let pool: string[] = [];
  const st: Json[] = [];
  const regs = new Map<number, Json>();
  const pop = (): Json => (st.length > 0 ? (st.pop() as Json) : null);
  let pos = 0;
  const n = buf.length;
  while (pos < n) {
    const c = buf[pos] as number;
    pos += 1;
    if (c === 0) break;
    let p: Uint8Array = new Uint8Array(0);
    if (c >= 0x80) {
      const l = u16(buf, pos);
      p = buf.subarray(pos + 2, pos + 2 + l);
      pos += 2 + l;
    }
    switch (c) {
      case 0x88: {
        // ConstantPool: cadenas UTF-8 separadas por NUL
        const k = u16(p, 0);
        const parts: string[] = [];
        let q = 2;
        while (parts.length < k) {
          const e = p.indexOf(0, q);
          const stop = e < 0 ? p.length : e;
          parts.push(
            Buffer.from(p.buffer, p.byteOffset + q, stop - q).toString("utf8"),
          );
          if (e < 0) break;
          q = e + 1;
        }
        pool = parts;
        break;
      }
      case 0x96: {
        for (const v of pushVals(p, pool, enc)) {
          switch (v.t) {
            case "str":
            case "num":
            case "bool":
              st.push(v.v);
              break;
            case "reg":
              st.push(regs.get(v.n) ?? null);
              break;
            default:
              st.push(null);
          }
        }
        break;
      }
      case 0x1c: {
        // GetVariable
        const nm = pop();
        if (thisIsGlobals && nm === "this") {
          st.push(glob);
        } else if (typeof nm === "string" && EXTERNAL_NAMES.has(nm)) {
          const marker = newDict();
          marker.__ext__ = nm;
          st.push(marker);
        } else {
          st.push(glob[memberKey(nm)] ?? null);
        }
        break;
      }
      case 0x1d:
      case 0x3c: {
        // SetVariable / DefineLocal
        const v = pop();
        const nm = pop();
        glob[memberKey(nm)] = v;
        break;
      }
      case 0x4e: {
        // GetMember
        const m = pop();
        const o = pop();
        if (Array.isArray(o)) {
          try {
            let i = pyInt(m);
            if (i < 0) i += o.length;
            st.push(i >= 0 && i < o.length ? (o[i] as Json) : null);
          } catch {
            st.push(null);
          }
        } else if (isDict(o)) {
          st.push(o[memberKey(m)] ?? null);
        } else {
          st.push(null);
        }
        break;
      }
      case 0x4f: {
        // SetMember
        const v = pop();
        const m = pop();
        const o = pop();
        if (Array.isArray(o)) {
          let i: number;
          try {
            i = pyInt(m);
          } catch {
            bump("list_strkey");
            break;
          }
          if (i < 0) {
            if (i + o.length < 0)
              throw new Error("índice de lista fuera de rango");
            i += o.length;
          }
          while (o.length <= i) o.push(null);
          o[i] = v;
        } else if (isDict(o)) {
          o[memberKey(m)] = v;
        }
        break;
      }
      case 0x40: {
        // NewObject
        const nm = pop();
        const na = pop();
        const args: Json[] = [];
        for (let i = pyInt(truthy(na) ? na : 0); i > 0; i--) args.push(pop());
        if (nm === "Array") {
          const first = args[0];
          if (
            args.length === 0 ||
            (args.length === 1 &&
              (typeof first === "number" || typeof first === "boolean"))
          ) {
            st.push(newDict());
          } else {
            st.push(args);
          }
        } else {
          st.push(newDict());
        }
        break;
      }
      case 0x43: {
        // InitObject
        const k = pyInt(pop());
        const o = newDict();
        for (let i = 0; i < k; i++) {
          const v = pop();
          const nm = pop();
          o[memberKey(nm)] = v;
        }
        st.push(o);
        break;
      }
      case 0x42: {
        // InitArray
        const k = pyInt(pop());
        const o: Json[] = [];
        for (let i = 0; i < k; i++) o.push(pop());
        st.push(o);
        break;
      }
      case 0x17:
        pop();
        break;
      case 0x4c:
        st.push(st.length > 0 ? (st[st.length - 1] as Json) : null);
        break;
      case 0x4d: {
        const a = pop();
        const b = pop();
        st.push(a);
        st.push(b);
        break;
      }
      case 0x87:
        regs.set(p[0] ?? 0, st.length > 0 ? (st[st.length - 1] as Json) : null);
        break;
      case 0x52:
      case 0x3d: {
        // CallMethod / CallFunction (System.security.allowDomain): se ignora
        if (c === 0x52) {
          pop();
          pop();
        } else {
          pop();
        }
        const na = pop();
        for (let i = pyInt(truthy(na) ? na : 0); i > 0; i--) pop();
        st.push(null);
        bump("call");
        break;
      }
      case 0x47:
      case 0x0a: {
        const b = pop();
        const a = pop();
        st.push(add(a, b));
        break;
      }
      case 0x21: {
        const b = pop();
        const a = pop();
        st.push(pyStr(a) + pyStr(b));
        break;
      }
      case 0x0b: {
        const b = pop();
        const a = pop();
        st.push(arith(a) - arith(b));
        break;
      }
      case 0x0c: {
        const b = pop();
        const a = pop();
        st.push(arith(a) * arith(b));
        break;
      }
      case 0x51:
        st.push(arith(pop()) - 1);
        break;
      case 0x50:
        st.push(arith(pop()) + 1);
        break;
      case 0x12:
        st.push(!truthy(pop()));
        break;
      case 0x4a: {
        // ToNumber: `Number(…)` de los lang del pack 1.8.102 (`C.X = Number(9)`)
        const v = pop();
        st.push(
          typeof v === "number"
            ? v
            : typeof v === "boolean"
              ? Number(v)
              : typeof v === "string"
                ? Number(v)
                : Number.NaN,
        );
        break;
      }
      case 0x4b: {
        // ToString: `String(…)` (`C.X = String("…")`)
        const v = pop();
        st.push(
          typeof v === "string"
            ? v
            : typeof v === "number"
              ? String(v)
              : typeof v === "boolean"
                ? String(v)
                : v === null
                  ? "null"
                  : JSON.stringify(v),
        );
        break;
      }
      case 0x41: {
        // DefineLocal2
        const k = memberKey(pop());
        if (!(k in glob)) glob[k] = null;
        break;
      }
      default:
        bump(`op_${c.toString(16).padStart(2, "0")}`);
        if (c === 0x9d || c === 0x99 || c === 0x9b || c === 0x8e) {
          bump("controlflow");
        }
    }
  }
}

/** Evalúa bloques de acciones ya extraídos, en orden, sobre un único `globals`. */
export function evaluateBlocks(
  blocks: Uint8Array[],
  enc: BufferEncoding = "utf8",
): EvalResult {
  const globals = newDict();
  const stats: Record<string, number> = {};
  for (const b of blocks) runBlock(b, globals, stats, enc);
  return { globals, stats };
}

/**
 * Evalúa un SWF de datos: solo se ejecutan los bloques de la raíz (`root/...`)
 * y los `DoInitAction`; cualquier otro bloque cuenta en `stats.nonroot_action`.
 */
export function evaluateData(
  swf: SwfFile,
  opts: { thisIsGlobals?: boolean } = {},
): EvalResult {
  const globals = newDict();
  const stats: Record<string, number> = {};
  // las cadenas literales de un SWF >= 6 son UTF-8 (la referencia Python las lee como latin1)
  const enc: BufferEncoding = swf.version >= 6 ? "utf8" : "latin1";
  for (const blk of allActions(swf)) {
    if (blk.where.startsWith("root/") || blk.where.startsWith("init")) {
      runBlock(blk.body, globals, stats, enc, opts.thisIsGlobals === true);
    } else {
      stats.nonroot_action = (stats.nonroot_action ?? 0) + 1;
    }
  }
  return { globals, stats };
}

/**
 * Un fichero de datos válido termina con `controlflow == 0` y sin `op_*`; si no,
 * es un error del pipeline (no se convierte a medias).
 */
export function assertDataFile(stats: Record<string, number>): void {
  const bad =
    (stats.controlflow ?? 0) > 0 ||
    Object.keys(stats).some((k) => k.startsWith("op_"));
  if (!bad) return;
  const sorted = Object.fromEntries(
    Object.entries(stats).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  throw new Error(`no es un SWF de datos: ${JSON.stringify(sorted)}`);
}

/** Marcador externo (`_parent`, `_root`, ...) que deja `GetVariable`. */
export function isExternalMarker(v: Json): boolean {
  return isDict(v) && Object.hasOwn(v, "__ext__");
}
