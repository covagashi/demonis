import { Bits } from "./bits";
import { readMatrix, readRect } from "./records";
import type { Matrix6 } from "./types";

/** Estilo de relleno de una forma (solo lo que el pipeline necesita). */
export interface FillStyle {
  /** 0x00 sólido, 0x10-0x13 degradado, 0x40-0x43 bitmap */
  type: number;
  /** solo en los rellenos de bitmap (0x40-0x43) */
  bitmapId?: number;
  /**
   * Matriz del relleno de bitmap: [a, b, c, d, tx, ty] con a..d tal cual vienen en el SWF
   * (twips por píxel de bitmap; 20 = 1:1) y tx/ty en px de Flash.
   */
  matrix?: Matrix6;
}

export interface ShapeStyles {
  /** todos los estilos de relleno, incluidos los que traen los `NewStyles` internos */
  fills: FillStyle[];
  /** número total de estilos de línea declarados */
  lineStyles: number;
  /** registros de borde y de cambio de estilo */
  records: number;
  /** posiciones de `fills` realmente usadas por algún borde */
  usedFills: Set<number>;
}

const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;
const u16 = (d: Uint8Array, p: number): number =>
  u8(d, p) | (u8(d, p + 1) << 8);

/** Tags: 2 = DefineShape, 22 = DefineShape2, 32 = DefineShape3, 83 = DefineShape4. */
const hasAlpha = (tag: number): boolean => tag === 32 || tag === 83;
const hasExtendedCount = (tag: number): boolean => tag !== 2;

function readStyleCount(
  d: Uint8Array,
  tag: number,
  p: number,
): { count: number; next: number } {
  const c = u8(d, p);
  if (c === 0xff && hasExtendedCount(tag)) {
    return { count: u16(d, p + 1), next: p + 3 };
  }
  return { count: c, next: p + 1 };
}

/** Lee un FILLSTYLE; devuelve el estilo y la posición siguiente. */
function readFillStyle(
  d: Uint8Array,
  tag: number,
  start: number,
): { fill: FillStyle; next: number } {
  const type = u8(d, start);
  let p = start + 1;
  const fill: FillStyle = { type };
  if (type === 0x00) {
    p += hasAlpha(tag) ? 4 : 3;
  } else if (type === 0x10 || type === 0x12 || type === 0x13) {
    p = readMatrix(d, p).next;
    const n = u8(d, p++) & 0x0f;
    p += n * (1 + (hasAlpha(tag) ? 4 : 3));
    if (type === 0x13) p += 2;
  } else if (type >= 0x40 && type <= 0x43) {
    fill.bitmapId = u16(d, p);
    const m = readMatrix(d, p + 2);
    fill.matrix = m.matrix;
    p = m.next;
  } else {
    throw new Error(`estilo de relleno desconocido 0x${type.toString(16)}`);
  }
  return { fill, next: p };
}

function readFillStyleArray(
  d: Uint8Array,
  tag: number,
  start: number,
): { fills: FillStyle[]; next: number } {
  const { count, next } = readStyleCount(d, tag, start);
  let p = next;
  const fills: FillStyle[] = [];
  for (let i = 0; i < count; i++) {
    const r = readFillStyle(d, tag, p);
    fills.push(r.fill);
    p = r.next;
  }
  return { fills, next: p };
}

function readLineStyleArray(
  d: Uint8Array,
  tag: number,
  start: number,
): { count: number; next: number } {
  const { count, next } = readStyleCount(d, tag, start);
  let p = next;
  for (let i = 0; i < count; i++) {
    p += 2; // ancho
    if (tag === 83) {
      const flags = u16(d, p);
      p += 2;
      if (((flags >> 4) & 3) === 2) p += 2; // límite de unión en inglete
      if ((flags >> 3) & 1) p = readFillStyle(d, tag, p).next;
      else p += 4;
    } else {
      p += hasAlpha(tag) ? 4 : 3;
    }
  }
  return { count, next: p };
}

/**
 * Recorre una `DefineShape` (tags 2, 22, 32 y 83) y devuelve sus estilos de relleno, incluidos
 * los que llegan en un `StyleChange` con `NewStyles` (arakne/swf 0.5.3 no pinta esas formas).
 * `offset` = inicio del cuerpo del tag dentro de `d`.
 */
export function parseShapeStyles(
  d: Uint8Array,
  tag: number,
  offset: number,
): ShapeStyles {
  let p = readRect(d, offset + 2).next;
  if (tag === 83) p = readRect(d, p).next + 1; // bounds sin trazos y flags
  const fills: FillStyle[] = [];
  const first = readFillStyleArray(d, tag, p);
  fills.push(...first.fills);
  const lines = readLineStyleArray(d, tag, first.next);
  let lineStyles = lines.count;
  let bits = new Bits(d, lines.next);
  let nFill = bits.ub(4);
  let nLine = bits.ub(4);
  let base = 0; // los índices de relleno de un StyleChange son relativos a su último array
  let records = 0;
  const used = new Set<number>();
  for (;;) {
    if (bits.ub(1) === 1) {
      records++;
      const straight = bits.ub(1);
      const n = bits.ub(4) + 2;
      if (straight) {
        if (bits.ub(1)) {
          bits.sb(n);
          bits.sb(n);
        } else {
          bits.ub(1);
          bits.sb(n);
        }
      } else {
        for (let i = 0; i < 4; i++) bits.sb(n);
      }
      continue;
    }
    const flags = bits.ub(5);
    if (flags === 0) break;
    records++;
    if (flags & 1) {
      const mb = bits.ub(5);
      bits.sb(mb);
      bits.sb(mb);
    }
    if (flags & 2) {
      const f0 = bits.ub(nFill);
      if (f0) used.add(base + f0 - 1);
    }
    if (flags & 4) {
      const f1 = bits.ub(nFill);
      if (f1) used.add(base + f1 - 1);
    }
    if (flags & 8) bits.ub(nLine);
    if (flags & 16) {
      bits.align();
      const nf = readFillStyleArray(d, tag, bits.byte);
      base = fills.length;
      fills.push(...nf.fills);
      const nl = readLineStyleArray(d, tag, nf.next);
      lineStyles += nl.count;
      bits = new Bits(d, nl.next);
      nFill = bits.ub(4);
      nLine = bits.ub(4);
    }
  }
  return { fills, lineStyles, records, usedFills: used };
}
