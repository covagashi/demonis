/** Matriz afín SVG [a, b, c, d, e, f] (x' = a*x + c*y + e, y' = b*x + d*y + f). */
export type Mat = [number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

/** Producto `m * n`: aplica primero `n` y después `m`. */
export function mul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function apply(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** Escala isótropa equivalente: raíz del valor absoluto del determinante. */
export function areaScale(m: Mat): number {
  return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
}

const TRANSFORM_FN = /([a-zA-Z]+)\s*\(([^)]*)\)/g;

/** Lista `transform` de SVG (matrix, translate, scale, rotate, skewX, skewY) a una matriz. */
export function parseTransform(value: string | undefined): Mat {
  if (value === undefined || value.trim() === "") return IDENTITY;
  let m: Mat = IDENTITY;
  for (const f of value.matchAll(TRANSFORM_FN)) {
    const name = f[1] as string;
    const a = (f[2] as string)
      .split(/[\s,]+/)
      .filter((s) => s.length > 0)
      .map(Number);
    let t: Mat;
    if (name === "matrix" && a.length === 6) t = a as Mat;
    else if (name === "translate") t = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (name === "scale") t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (name === "rotate") {
      const r = ((a[0] ?? 0) * Math.PI) / 180;
      const rot: Mat = [
        Math.cos(r),
        Math.sin(r),
        -Math.sin(r),
        Math.cos(r),
        0,
        0,
      ];
      const cx = a[1] ?? 0;
      const cy = a[2] ?? 0;
      t =
        a.length === 3
          ? mul(mul([1, 0, 0, 1, cx, cy], rot), [1, 0, 0, 1, -cx, -cy])
          : rot;
    } else if (name === "skewX") {
      t = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    } else if (name === "skewY") {
      t = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    } else throw new Error(`transform no soportado: ${name}`);
    m = mul(m, t);
  }
  return m;
}

export function formatNumber(v: number): string {
  return String(Number(v.toFixed(6)));
}
