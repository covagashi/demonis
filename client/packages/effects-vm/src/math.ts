import type { Cx8, Matrix6 } from "./ir";

export const ident = (): Matrix6 => [1, 0, 0, 1, 0, 0];

/** `p * c`: la matriz del hijo `c` dentro de la del padre `p` (convención de Flash). */
export function mul(p: Matrix6, c: Matrix6): Matrix6 {
  return [
    p[0] * c[0] + p[2] * c[1],
    p[1] * c[0] + p[3] * c[1],
    p[0] * c[2] + p[2] * c[3],
    p[1] * c[2] + p[3] * c[3],
    p[0] * c[4] + p[2] * c[5] + p[4],
    p[1] * c[4] + p[3] * c[5] + p[5],
  ];
}

export function cxMul(p: Cx8 | null, c: Cx8 | null): Cx8 | null {
  if (!p) return c;
  if (!c) return p;
  return [
    p[0] * c[0],
    p[1] * c[1],
    p[2] * c[2],
    p[3] * c[3],
    p[4] + p[0] * c[4],
    p[5] + p[1] * c[5],
    p[6] + p[2] * c[6],
    p[7] + p[3] * c[7],
  ];
}

export function isIdentityCx(c: Cx8): boolean {
  return (
    c[0] === 1 &&
    c[1] === 1 &&
    c[2] === 1 &&
    c[3] === 1 &&
    c[4] === 0 &&
    c[5] === 0 &&
    c[6] === 0 &&
    c[7] === 0
  );
}

/** Número -> texto como AVM1 (15 cifras significativas). */
export function numToStr(v: number): string {
  if (Number.isNaN(v)) return "NaN";
  if (v === Number.POSITIVE_INFINITY) return "Infinity";
  if (v === Number.NEGATIVE_INFINITY) return "-Infinity";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  return String(Number.parseFloat(v.toPrecision(15)));
}

/** `Math.round` de AS: redondea la mitad hacia arriba. */
const round = (x = 0): number => Math.floor(x + 0.5);

/**
 * Funciones de `Math` que usan los efectos. `random` no está aquí: sale del generador sembrado de
 * la máquina. Los argumentos que faltan llegan como `undefined` y se tratan como en JS (NaN).
 */
export const MATH_FUNCTIONS: Record<string, (...x: number[]) => number> = {
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sqrt: Math.sqrt,
  pow: Math.pow,
  exp: Math.exp,
  log: Math.log,
  floor: Math.floor,
  ceil: Math.ceil,
  round,
  min: (x = Number.NaN, y = Number.NaN) => Math.min(x, y),
  max: (x = Number.NaN, y = Number.NaN) => Math.max(x, y),
};

export const MATH_CONSTANTS: Record<string, number> = {
  PI: Math.PI,
  E: Math.E,
  SQRT2: Math.SQRT2,
};
