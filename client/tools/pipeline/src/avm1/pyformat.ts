/**
 * Formato idéntico a repr() de Python 3: necesario para que el texto
 * desensamblado coincida byte a byte con swflib.py (hashes de `pattern`).
 */

/** repr(float) de CPython: dígitos más cortos, fija si -4 <= exp10 < 16. */
export function pyFloat(v: number): string {
  if (Number.isNaN(v)) return "nan";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (v === 0) return Object.is(v, -0) ? "-0.0" : "0.0";
  const neg = v < 0;
  const parts = Math.abs(v).toExponential().split("e");
  const mant = parts[0] ?? "0";
  const exp10 = Number(parts[1] ?? "0");
  const digits = mant.replace(".", "");
  let s: string;
  if (exp10 < -4 || exp10 >= 16) {
    const m = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
    s = `${m}e${exp10 < 0 ? "-" : "+"}${String(Math.abs(exp10)).padStart(2, "0")}`;
  } else if (exp10 >= 0) {
    s =
      digits.length > exp10 + 1
        ? `${digits.slice(0, exp10 + 1)}.${digits.slice(exp10 + 1)}`
        : `${digits}${"0".repeat(exp10 + 1 - digits.length)}.0`;
  } else {
    s = `0.${"0".repeat(-exp10 - 1)}${digits}`;
  }
  return neg ? `-${s}` : s;
}

/** repr(int) de Python */
export function pyInt(v: number): string {
  return String(v);
}

/** repr(str) de Python para cadenas latin1 (code points <= 0xff). */
export function pyReprStr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (ch === "\\") out += "\\\\";
    else if (ch === q) out += `\\${q}`;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (
      c < 0x20 ||
      c === 0x7f ||
      (c >= 0x80 && c <= 0xa0) ||
      c === 0xad ||
      c > 0xff
    )
      out += `\\x${c.toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return out + q;
}

/**
 * round(v, 6) de Python (mitad hacia par), exacto sobre el double:
 * v * 1e6 = M * 5^6 * 2^(E-1069), evaluado con BigInt.
 */
export function roundHalfEven6(v: number): number {
  const b = Buffer.alloc(8);
  b.writeDoubleLE(v);
  const bits = b.readBigUInt64LE(0);
  const sign = bits >> 63n ? -1 : 1;
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & 0xfffffffffffffn;
  const m = exp === 0 ? frac : frac | 0x10000000000000n;
  const e = (exp === 0 ? 1 : exp) - 1069;
  if (m === 0n) return v;
  const num = m * 15625n;
  let q: bigint;
  if (e >= 0) {
    q = num << BigInt(e);
  } else {
    const den = 1n << BigInt(-e);
    const div = num / den;
    const r = num % den;
    const twice = r * 2n;
    q =
      twice > den
        ? div + 1n
        : twice === den
          ? div % 2n === 0n
            ? div
            : div + 1n
          : div;
  }
  return (sign * Number(q)) / 1e6;
}
