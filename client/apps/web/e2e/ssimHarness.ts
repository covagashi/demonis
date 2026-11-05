/**
 * SSIM de luminancia para las capturas de los tests de UI (sprint 29, T11). Misma definición que
 * `tools/pipeline/src/verify/ssim.ts` (sprint 10, T1: ventana uniforme de 8x8 con paso 1, constantes
 * de Wang), reescrita aquí porque `apps/` no puede importar `tools/pipeline` (regla
 * `nadie-importa-pipeline`). A diferencia de la del pipeline, cuentan todas las ventanas (las
 * entradas son capturas opacas de pantalla completa). RGBA crudo del mismo tamaño.
 */

const WINDOW = 8;
const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;

function luma(rgba: Uint8Array, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] =
      0.299 * (rgba[i * 4] as number) +
      0.587 * (rgba[i * 4 + 1] as number) +
      0.114 * (rgba[i * 4 + 2] as number);
  }
  return out;
}

/** Imagen integral de `f(a, b)` con una fila y una columna de ceros. */
function integral(
  a: Float64Array,
  b: Float64Array,
  w: number,
  h: number,
  f: (x: number, y: number) => number,
): Float64Array {
  const s = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += f(a[y * w + x] as number, b[y * w + x] as number);
      s[(y + 1) * (w + 1) + x + 1] = (s[y * (w + 1) + x + 1] as number) + row;
    }
  }
  return s;
}

export interface SsimResult {
  mean: number;
  min: number;
  windows: number;
}

export function ssim(
  rgbaA: Uint8Array,
  rgbaB: Uint8Array,
  w: number,
  h: number,
): SsimResult {
  const n = w * h;
  if (rgbaA.length !== n * 4 || rgbaB.length !== n * 4) {
    throw new Error("ssim: las dos imágenes deben ser RGBA del tamaño dado");
  }
  const a = luma(rgbaA, n);
  const b = luma(rgbaB, n);
  const sa = integral(a, b, w, h, (x) => x);
  const sb = integral(a, b, w, h, (_, y) => y);
  const saa = integral(a, b, w, h, (x) => x * x);
  const sbb = integral(a, b, w, h, (_, y) => y * y);
  const sab = integral(a, b, w, h, (x, y) => x * y);
  const box = (s: Float64Array, x: number, y: number): number =>
    (s[(y + WINDOW) * (w + 1) + x + WINDOW] as number) -
    (s[y * (w + 1) + x + WINDOW] as number) -
    (s[(y + WINDOW) * (w + 1) + x] as number) +
    (s[y * (w + 1) + x] as number);
  const area = WINDOW * WINDOW;
  let sum = 0;
  let min = 1;
  let windows = 0;
  for (let y = 0; y + WINDOW <= h; y++) {
    for (let x = 0; x + WINDOW <= w; x++) {
      const ma = box(sa, x, y) / area;
      const mb = box(sb, x, y) / area;
      const va = box(saa, x, y) / area - ma * ma;
      const vb = box(sbb, x, y) / area - mb * mb;
      const cov = box(sab, x, y) / area - ma * mb;
      const v =
        ((2 * ma * mb + C1) * (2 * cov + C2)) /
        ((ma * ma + mb * mb + C1) * (va + vb + C2));
      sum += v;
      if (v < min) min = v;
      windows++;
    }
  }
  return { mean: windows === 0 ? 1 : sum / windows, min, windows };
}
