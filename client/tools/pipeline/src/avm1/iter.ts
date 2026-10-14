import { opName } from "./opcodes";

/**
 * Valores de pila etiquetados. La distinción `int` reproduce `isinstance(n, int)`
 * de Python: int32, dobles integrales y booleanos cuentan como int;
 * float32 y dobles no integrales no.
 */
export type Pushed =
  | { t: "str"; v: string }
  | { t: "num"; v: number; int: boolean }
  | { t: "bool"; v: boolean }
  | { t: "null" }
  | { t: "undef" }
  | { t: "reg"; n: number };

const STR = "latin1" as const;

/** byte en p (0 fuera de rango): recorrido tolerante a cortes, como el oráculo */
const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);

function dv(d: Uint8Array, p: number): DataView {
  return new DataView(d.buffer, d.byteOffset + p);
}

function cstr(
  d: Uint8Array,
  p: number,
  enc: BufferEncoding = STR,
): [string, number] {
  const e = d.indexOf(0, p);
  if (e < 0) throw new Error("cadena sin terminador NUL");
  return [Buffer.from(d.buffer, d.byteOffset + p, e - p).toString(enc), e + 1];
}

/**
 * Port de push_vals de swflib.py. `encoding` es el de las cadenas literales (tipo 0):
 * latin1 como la referencia (paridad de los desensamblados) o utf8 (SWF >= 6; datos).
 */
export function pushVals(
  p: Uint8Array,
  pool: string[],
  encoding: BufferEncoding = STR,
): Pushed[] {
  const out: Pushed[] = [];
  let i = 0;
  while (i < p.length) {
    const t = p[i];
    i += 1;
    if (t === 0) {
      const [s, ni] = cstr(p, i, encoding);
      out.push({ t: "str", v: s });
      i = ni;
    } else if (t === 1) {
      out.push({ t: "num", v: dv(p, i).getFloat32(0, true), int: false });
      i += 4;
    } else if (t === 2) {
      out.push({ t: "null" });
    } else if (t === 3) {
      out.push({ t: "undef" });
    } else if (t === 4) {
      out.push({ t: "reg", n: u8(p, i) });
      i += 1;
    } else if (t === 5) {
      out.push({ t: "bool", v: u8(p, i) !== 0 });
      i += 1;
    } else if (t === 6) {
      const raw = Buffer.alloc(8);
      raw.set(p.subarray(i + 4, i + 8), 0);
      raw.set(p.subarray(i, i + 4), 4);
      const v = raw.readDoubleLE(0);
      out.push({ t: "num", v, int: Number.isInteger(v) });
      i += 8;
    } else if (t === 7) {
      out.push({ t: "num", v: dv(p, i).getInt32(0, true), int: true });
      i += 4;
    } else if (t === 8) {
      const k = u8(p, i);
      i += 1;
      const v = k < pool.length ? pool[k] : undefined;
      out.push(v === undefined ? { t: "null" } : { t: "str", v });
    } else if (t === 9) {
      const k = u16(p, i);
      i += 2;
      const v = k < pool.length ? pool[k] : undefined;
      out.push(v === undefined ? { t: "null" } : { t: "str", v });
    } else {
      break;
    }
  }
  return out;
}

export interface IterOp {
  depth: number;
  name: string;
  args: unknown[];
}

/** Port de iter_ops de swflib.py: recorrido plano entrando en funciones y With. */
export function* iterOps(
  buf: Uint8Array,
  pool: string[] = [],
  depth = 0,
): Generator<IterOp> {
  let pos = 0;
  while (pos < buf.length) {
    const c = u8(buf, pos);
    pos += 1;
    if (c === 0) return;
    const name = opName(c);
    if (c < 0x80) {
      yield { depth, name, args: [] };
      continue;
    }
    const l = u16(buf, pos);
    const p = buf.subarray(pos + 2, pos + 2 + l);
    pos += 2 + l;
    if (c === 0x88) {
      const n = u16(p, 0);
      const parts: string[] = [];
      let q = 2;
      for (let i = 0; i < n && q <= p.length; i++) {
        const e = p.indexOf(0, q);
        const stop = e < 0 ? p.length : e;
        parts.push(
          Buffer.from(p.buffer, p.byteOffset + q, stop - q).toString("latin1"),
        );
        q = stop + 1;
      }
      pool.length = 0;
      pool.push(...parts.slice(0, n));
      yield { depth, name, args: [] };
    } else if (c === 0x96) {
      yield { depth, name, args: pushVals(p, pool) };
    } else if (c === 0x9b || c === 0x8e) {
      let q = 0;
      const [fn, fq] = cstr(p, q);
      q = fq;
      const n = u16(p, q);
      q += 2;
      const params: string[] = [];
      if (c === 0x8e) {
        q += 3;
        for (let i = 0; i < n; i++) {
          q += 1;
          const [s, nq] = cstr(p, q);
          params.push(s);
          q = nq;
        }
      } else {
        for (let i = 0; i < n; i++) {
          const [s, nq] = cstr(p, q);
          params.push(s);
          q = nq;
        }
      }
      const size = u16(p, q);
      yield { depth, name, args: [fn, ...params] };
      yield* iterOps(buf.subarray(pos, pos + size), [...pool], depth + 1);
      pos += size;
      yield { depth, name: "EndFunction", args: [] };
    } else if (c === 0x94) {
      const size = u16(p, 0);
      yield { depth, name, args: [] };
      yield* iterOps(buf.subarray(pos, pos + size), [...pool], depth + 1);
      pos += size;
    } else if (c === 0x8c || c === 0x8b) {
      const e = p.indexOf(0, 0);
      const s = Buffer.from(
        p.buffer,
        p.byteOffset,
        e < 0 ? p.length : e,
      ).toString("latin1");
      yield { depth, name, args: [s] };
    } else if (c === 0x99 || c === 0x9d) {
      yield { depth, name, args: [dv(p, 0).getInt16(0, true)] };
    } else if (c === 0x81) {
      yield { depth, name, args: [u16(p, 0)] };
    } else if (c === 0x87) {
      yield { depth, name, args: [u8(p, 0)] };
    } else {
      yield { depth, name, args: [p] };
    }
  }
}
