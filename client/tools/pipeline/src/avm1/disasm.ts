import { opName } from "./opcodes";
import { pyFloat, pyInt, pyReprStr, roundHalfEven6 } from "./pyformat";

const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);

function dv(d: Uint8Array, p: number): DataView {
  return new DataView(d.buffer, d.byteOffset + p);
}

function latin1(d: Uint8Array, a: number, b: number): string {
  return Buffer.from(d.buffer, d.byteOffset + a, b - a).toString("latin1");
}

/** Port de decode_push de swflib.py (formato de texto, no valores). */
function decodePush(p: Uint8Array, pool: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < p.length) {
    const t = p[i];
    i += 1;
    if (t === 0) {
      const e = p.indexOf(0, i);
      if (e < 0) throw new Error("cadena sin terminador NUL");
      out.push(pyReprStr(latin1(p, i, e)));
      i = e + 1;
    } else if (t === 1) {
      out.push(pyFloat(roundHalfEven6(dv(p, i).getFloat32(0, true))));
      i += 4;
    } else if (t === 2) {
      out.push("null");
    } else if (t === 3) {
      out.push("undefined");
    } else if (t === 4) {
      out.push(`r:${u8(p, i)}`);
      i += 1;
    } else if (t === 5) {
      out.push(u8(p, i) ? "true" : "false");
      i += 1;
    } else if (t === 6) {
      const raw = Buffer.alloc(8);
      raw.set(p.subarray(i + 4, i + 8), 0);
      raw.set(p.subarray(i, i + 4), 4);
      const v = raw.readDoubleLE(0);
      if (!Number.isFinite(v)) throw new Error("double no finito");
      out.push(Number.isInteger(v) ? pyInt(v) : pyFloat(v));
      i += 8;
    } else if (t === 7) {
      out.push(pyInt(dv(p, i).getInt32(0, true)));
      i += 4;
    } else if (t === 8) {
      const k = u8(p, i);
      i += 1;
      const v = k < pool.length ? pool[k] : undefined;
      out.push(v === undefined ? `c${k}` : pyReprStr(v));
    } else if (t === 9) {
      const k = u16(p, i);
      i += 2;
      const v = k < pool.length ? pool[k] : undefined;
      out.push(v === undefined ? `c${k}` : pyReprStr(v));
    } else {
      out.push(`?${t}`);
      break;
    }
  }
  return out;
}

function hex4(n: number): string {
  return n.toString(16).padStart(4, "0");
}

export interface DisasmOpts {
  normalize?: boolean;
  pool?: string[];
  indent?: number;
  out?: string[];
}

/** Port de disasm de swflib.py; con normalize sin offsets y saltos +n. */
export function disasm(buf: Uint8Array, opts: DisasmOpts = {}): string[] {
  const normalize = opts.normalize === true;
  const pool = opts.pool ?? [];
  const indent = opts.indent ?? 0;
  const out = opts.out ?? [];
  const pad = "  ".repeat(indent);
  const prefix = (off: number) => (normalize ? "" : `${hex4(off)} `);
  let pos = 0;
  while (pos < buf.length) {
    const off = pos;
    const c = u8(buf, pos);
    pos += 1;
    if (c === 0) {
      out.push(`${pad}${prefix(off)}End`);
      break;
    }
    const name = opName(c);
    if (c < 0x80) {
      out.push(`${pad}${prefix(off)}${name}`);
      continue;
    }
    const l = u16(buf, pos);
    const p = buf.subarray(pos + 2, pos + 2 + l);
    pos += 2 + l;
    let arg = "";
    if (c === 0x88) {
      const n = u16(p, 0);
      const parts: string[] = [];
      let q = 2;
      for (let i = 0; i < n && q <= p.length; i++) {
        const e = p.indexOf(0, q);
        const stop = e < 0 ? p.length : e;
        parts.push(latin1(p, q, stop));
        q = stop + 1;
      }
      pool.length = 0;
      pool.push(...parts.slice(0, n));
      arg = `${n} strings`;
    } else if (c === 0x96) {
      arg = decodePush(p, pool).join(", ");
    } else if (c === 0x99 || c === 0x9d) {
      const rel = dv(p, 0).getInt16(0, true);
      arg = normalize
        ? `${rel >= 0 ? "+" : ""}${rel}`
        : `loc${hex4(pos + rel)}`;
    } else if (c === 0x87) {
      arg = `r:${u8(p, 0)}`;
    } else if (c === 0x81) {
      arg = String(u16(p, 0));
    } else if (c === 0x8c || c === 0x8b) {
      const e = p.indexOf(0, 0);
      arg = pyReprStr(latin1(p, 0, e < 0 ? p.length : e));
    } else if (c === 0x83) {
      const e = p.indexOf(0, 0);
      const e2 = e < 0 ? -1 : p.indexOf(0, e + 1);
      const a = latin1(p, 0, e < 0 ? p.length : e);
      const b = e2 < 0 ? "" : latin1(p, e + 1, e2);
      arg = `${pyReprStr(a)},${pyReprStr(b)}`;
    } else if (c === 0x9f) {
      arg = `play=${u8(p, 0) & 1}`;
    } else if (c === 0x9a) {
      arg = `flags=${u8(p, 0)}`;
    } else if (c === 0x9b || c === 0x8e) {
      let q = 0;
      const e = p.indexOf(0, q);
      const fn = latin1(p, q, e < 0 ? p.length : e);
      q = (e < 0 ? p.length : e) + 1;
      const n = u16(p, q);
      q += 2;
      const params: string[] = [];
      if (c === 0x8e) {
        q += 1;
        q += 2;
        for (let i = 0; i < n; i++) {
          const r = u8(p, q);
          q += 1;
          const e2 = p.indexOf(0, q);
          const stop = e2 < 0 ? p.length : e2;
          params.push(`${r ? `r${r}:` : ""}${latin1(p, q, stop)}`);
          q = stop + 1;
        }
      } else {
        for (let i = 0; i < n; i++) {
          const e2 = p.indexOf(0, q);
          const stop = e2 < 0 ? p.length : e2;
          params.push(latin1(p, q, stop));
          q = stop + 1;
        }
      }
      const size = u16(p, q);
      out.push(`${pad}${prefix(off)}${name} ${fn}(${params.join(", ")}) {`);
      disasm(buf.subarray(pos, pos + size), {
        normalize,
        pool: [...pool],
        indent: indent + 1,
        out,
      });
      pos += size;
      out.push(`${pad}}`);
      continue;
    } else if (c === 0x94) {
      const size = u16(p, 0);
      out.push(`${pad}${prefix(off)}With {`);
      disasm(buf.subarray(pos, pos + size), {
        normalize,
        pool: [...pool],
        indent: indent + 1,
        out,
      });
      pos += size;
      out.push(`${pad}}`);
      continue;
    } else {
      arg = Buffer.from(p.buffer, p.byteOffset, p.length).toString("hex");
    }
    out.push(`${pad}${prefix(off)}${name} ${arg}`);
  }
  return out;
}
