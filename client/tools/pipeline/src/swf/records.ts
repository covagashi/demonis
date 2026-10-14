import { Bits } from "./bits";
import type { CxForm, Matrix6, Rect } from "./types";

export function round6(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

export function readRect(
  data: Uint8Array,
  pos: number,
): { rect: Rect; next: number } {
  const b = new Bits(data, pos);
  const n = b.ub(5);
  const rect = {
    xmin: b.sb(n),
    xmax: b.sb(n),
    ymin: b.sb(n),
    ymax: b.sb(n),
  };
  b.align();
  return { rect, next: b.byte };
}

/** ancho/alto en píxeles de Flash (twips / 20) */
export function rectSizePx(r: Rect): [number, number] {
  return [(r.xmax - r.xmin) / 20, (r.ymax - r.ymin) / 20];
}

/**
 * MATRIX -> [a, b, c, d, tx, ty] convención Pixi:
 * a = ScaleX, b = RotateSkew0, c = RotateSkew1, d = ScaleY, tx/ty = translate/20.
 */
export function readMatrix(
  data: Uint8Array,
  pos: number,
): { matrix: Matrix6; next: number } {
  const b = new Bits(data, pos);
  let a = 1;
  let d = 1;
  let r0 = 0;
  let r1 = 0;
  if (b.ub(1)) {
    const n = b.ub(5);
    a = b.fb(n);
    d = b.fb(n);
  }
  if (b.ub(1)) {
    const n = b.ub(5);
    r0 = b.fb(n);
    r1 = b.fb(n);
  }
  const n = b.ub(5);
  const tx = b.sb(n) / 20;
  const ty = b.sb(n) / 20;
  b.align();
  return {
    matrix: [round6(a), round6(r0), round6(r1), round6(d), tx, ty],
    next: b.byte,
  };
}

/**
 * CXFORM / CXFORMWITHALPHA: multiplicadores por defecto 256 (8.8), sumas 0.
 */
export function readCxForm(
  data: Uint8Array,
  pos: number,
  withAlpha: boolean,
): { cx: CxForm; next: number } {
  const b = new Bits(data, pos);
  const hasAdd = b.ub(1) === 1;
  const hasMul = b.ub(1) === 1;
  const nbits = b.ub(4);
  const k = withAlpha ? 4 : 3;
  const mul: number[] = new Array(k).fill(256);
  const add: number[] = new Array(k).fill(0);
  if (hasMul) for (let i = 0; i < k; i++) mul[i] = b.sb(nbits);
  if (hasAdd) for (let i = 0; i < k; i++) add[i] = b.sb(nbits);
  b.align();
  return { cx: { mul, add }, next: b.byte };
}
