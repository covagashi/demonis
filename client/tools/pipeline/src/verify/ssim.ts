/**
 * SSIM sobre luminancia (sprint 10, T1): ventana uniforme de 8x8 con paso 1, constantes de Wang
 * (K1 = 0,01, K2 = 0,03, L = 255), calculada con imágenes integrales. Las entradas son RGBA crudo
 * del mismo tamaño; el alfa se compone sobre un fondo gris medio para que cuenten tanto las
 * diferencias de forma como las de transparencia.
 */

export const SSIM_WINDOW = 8;
const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;
/** Fondo sobre el que se compone el alfa (gris medio: se ven tanto el negro como el blanco). */
const BACKGROUND = 128;

export interface SsimOptions {
  /** tamaño de la ventana (por defecto 8) */
  window?: number;
  /** si es cierto (por defecto), solo cuentan las ventanas que tocan un píxel con contenido en alguna imagen */
  activeOnly?: boolean;
  /** alfa a partir del cual un píxel cuenta como contenido (por defecto 8 de 255) */
  alphaThreshold?: number;
}

export interface SsimResult {
  /** SSIM medio de las ventanas consideradas (1 si no hay ninguna) */
  mean: number;
  /** ventanas consideradas */
  windows: number;
  /** SSIM mínimo de una ventana */
  min: number;
}

/** Luminancia (Rec. 601) con el alfa compuesto sobre el fondo gris. */
function luma(rgba: Uint8Array, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (rgba[i * 4 + 3] as number) / 255;
    const y =
      0.299 * (rgba[i * 4] as number) +
      0.587 * (rgba[i * 4 + 1] as number) +
      0.114 * (rgba[i * 4 + 2] as number);
    out[i] = y * a + BACKGROUND * (1 - a);
  }
  return out;
}

/** Imagen integral con una fila y una columna de ceros. */
function integral(
  v: (i: number) => number,
  w: number,
  h: number,
): Float64Array {
  const s = w + 1;
  const out = new Float64Array(s * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += v(y * w + x);
      out[(y + 1) * s + x + 1] = (out[y * s + x + 1] as number) + row;
    }
  }
  return out;
}

const box = (
  t: Float64Array,
  s: number,
  x: number,
  y: number,
  k: number,
): number =>
  (t[(y + k) * s + x + k] as number) -
  (t[y * s + x + k] as number) -
  (t[(y + k) * s + x] as number) +
  (t[y * s + x] as number);

/** Rellena (centrado, con el fondo gris y alfa 0) hasta que cada lado mida al menos `min`. */
function padTo(
  rgba: Uint8Array,
  w: number,
  h: number,
  min: number,
): { data: Uint8Array; w: number; h: number } {
  if (w >= min && h >= min) return { data: rgba, w, h };
  const nw = Math.max(w, min);
  const nh = Math.max(h, min);
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < h; y++) {
    out.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * nw * 4);
  }
  return { data: out, w: nw, h: nh };
}

/** SSIM entre dos imágenes RGBA crudas del mismo tamaño. */
export function ssim(
  a: Uint8Array,
  b: Uint8Array,
  width: number,
  height: number,
  opts: SsimOptions = {},
): SsimResult {
  if (a.length !== width * height * 4 || b.length !== width * height * 4) {
    throw new Error("ssim: las dos imágenes deben ser RGBA del tamaño dado");
  }
  const k = opts.window ?? SSIM_WINDOW;
  const activeOnly = opts.activeOnly ?? true;
  const aTh = opts.alphaThreshold ?? 8;
  const pa = padTo(a, width, height, k);
  const pb = padTo(b, width, height, k);
  const w = pa.w;
  const h = pa.h;
  const n = w * h;
  const la = luma(pa.data, n);
  const lb = luma(pb.data, n);
  const s = w + 1;
  const ia = integral((i) => la[i] as number, w, h);
  const ib = integral((i) => lb[i] as number, w, h);
  const iaa = integral((i) => (la[i] as number) ** 2, w, h);
  const ibb = integral((i) => (lb[i] as number) ** 2, w, h);
  const iab = integral((i) => (la[i] as number) * (lb[i] as number), w, h);
  const ic = integral(
    (i) =>
      (pa.data[i * 4 + 3] as number) > aTh ||
      (pb.data[i * 4 + 3] as number) > aTh
        ? 1
        : 0,
    w,
    h,
  );
  const area = k * k;
  let sum = 0;
  let windows = 0;
  let min = 1;
  for (let y = 0; y + k <= h; y++) {
    for (let x = 0; x + k <= w; x++) {
      if (activeOnly && box(ic, s, x, y, k) === 0) continue;
      const mx = box(ia, s, x, y, k) / area;
      const my = box(ib, s, x, y, k) / area;
      const vx = Math.max(0, box(iaa, s, x, y, k) / area - mx * mx);
      const vy = Math.max(0, box(ibb, s, x, y, k) / area - my * my);
      const cov = box(iab, s, x, y, k) / area - mx * my;
      const v =
        ((2 * mx * my + C1) * (2 * cov + C2)) /
        ((mx * mx + my * my + C1) * (vx + vy + C2));
      sum += v;
      windows++;
      if (v < min) min = v;
    }
  }
  return {
    mean: windows === 0 ? 1 : sum / windows,
    windows,
    min: windows === 0 ? 1 : min,
  };
}

/** Copia de `src` desplazada (`dx`, `dy`) px; lo que sale del lienzo se pierde y los huecos son transparentes. */
export function shiftRgba(
  src: Uint8Array,
  width: number,
  height: number,
  dx: number,
  dy: number,
): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= height) continue;
    const x0 = Math.max(0, dx);
    const x1 = Math.min(width, width + dx);
    if (x1 <= x0) continue;
    out.set(
      src.subarray((sy * width + x0 - dx) * 4, (sy * width + x1 - dx) * 4),
      (y * width + x0) * 4,
    );
  }
  return out;
}

/**
 * SSIM tras buscar el mejor desplazamiento de `b` (hasta `radius` px en cada eje). Sirve para las
 * imágenes que se alinean por la caja de su contenido (iconos y artworks): un píxel semitransparente
 * en un borde mueve la caja y desalinea todo el dibujo. A igualdad gana el desplazamiento menor.
 */
export function ssimBestShift(
  a: Uint8Array,
  b: Uint8Array,
  width: number,
  height: number,
  radius: number,
  opts: SsimOptions = {},
): SsimResult & { dx: number; dy: number } {
  let best = { ...ssim(a, b, width, height, opts), dx: 0, dy: 0 };
  const shifts: [number, number][] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx !== 0 || dy !== 0) shifts.push([dx, dy]);
    }
  }
  shifts.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  for (const [dx, dy] of shifts) {
    const r = ssim(a, shiftRgba(b, width, height, dx, dy), width, height, opts);
    if (r.mean > best.mean + 1e-9) best = { ...r, dx, dy };
  }
  return best;
}
