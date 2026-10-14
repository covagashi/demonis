import { formatNumber } from "./matrix";

export interface SvgBounds {
  /** ancho y alto del lienzo, en px de Flash */
  width: number;
  height: number;
  /** posición del (0,0) del símbolo dentro del lienzo, en px de Flash */
  originX: number;
  originY: number;
}

const HEAD_LEN = 4096;

/**
 * Bounds del contenido de un SVG de arakne en px de Flash. Arakne escribe
 * `width`/`height` en el elemento raíz (o un `viewBox`) y envuelve el símbolo en
 * un `<g transform="matrix(1, 0, 0, 1, tx, ty)">` cuyo desplazamiento es la
 * posición del (0,0) del símbolo dentro del lienzo.
 */
export function svgBounds(svg: string): SvgBounds {
  const head = svg.slice(0, HEAD_LEN);
  const root = /<svg\b[^>]*>/.exec(head);
  if (!root) throw new Error("svgBounds: sin elemento <svg>");
  const tag = root[0];
  const attr = (name: string): string | undefined =>
    new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  const num = (v: string | undefined): number | undefined => {
    if (v === undefined) return undefined;
    const n = Number.parseFloat(v);
    return Number.isFinite(n) ? n : undefined;
  };
  let width = num(attr("width"));
  let height = num(attr("height"));
  let vbX = 0;
  let vbY = 0;
  const vb = attr("viewBox");
  if (vb !== undefined) {
    const p = vb.split(/[\s,]+/).map(Number);
    if (p.length === 4 && p.every(Number.isFinite)) {
      vbX = p[0] as number;
      vbY = p[1] as number;
      width ??= p[2] as number;
      height ??= p[3] as number;
    }
  }
  if (width === undefined || height === undefined) {
    throw new Error("svgBounds: el SVG no declara tamaño");
  }
  // envoltorio: primer <g transform="matrix(a, b, c, d, tx, ty)"> tras la raíz
  const after = head.slice((root.index ?? 0) + tag.length);
  const wrap = /^\s*<g\b[^>]*\stransform="matrix\(([^)]*)\)"/.exec(after);
  let originX = -vbX;
  let originY = -vbY;
  if (wrap) {
    const m = (wrap[1] as string).split(/[\s,]+/).map(Number);
    if (m.length === 6 && m.every(Number.isFinite)) {
      originX = (m[4] as number) - vbX;
      originY = (m[5] as number) - vbY;
    }
  }
  return { width, height, originX, originY };
}

/**
 * Amplía `width`/`height` del SVG (hacia la derecha y abajo) hasta un múltiplo de
 * `1 / scale` para que el raster a esa escala tenga un número entero de píxeles y la
 * escala efectiva sea exactamente `scale`. Devuelve también el tamaño resultante.
 */
export function padToGrid(
  svg: string,
  scale: number,
): { svg: string; width: number; height: number } {
  const b = svgBounds(svg);
  const width = Math.max(1, Math.ceil(round(b.width * scale))) / scale;
  const height = Math.max(1, Math.ceil(round(b.height * scale))) / scale;
  if (width === b.width && height === b.height) return { svg, width, height };
  const root = /<svg\b[^>]*>/.exec(svg);
  if (!root) throw new Error("padToGrid: sin elemento <svg>");
  let tag = root[0];
  tag = tag.replace(/(\swidth=")[^"]*(")/, `$1${formatNumber(width)}px$2`);
  tag = tag.replace(/(\sheight=")[^"]*(")/, `$1${formatNumber(height)}px$2`);
  const at = root.index ?? 0;
  return {
    svg: svg.slice(0, at) + tag + svg.slice(at + root[0].length),
    width,
    height,
  };
}

/** Quita ruido de coma flotante antes de `ceil` (55.2 * 2 = 110.4 pero 0.1 * 30 = 3.0000000000000004). */
function round(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}
