/**
 * Preparación de los SVG de FFDec para compararlos con nuestras salidas (sprint 10, T1):
 * normalización de trazos finos y reubicación del (0,0) del símbolo en un lienzo común.
 */

import { fixHairlines } from "../vector/hairlines";
import { areaScale, formatNumber } from "../vector/matrix";
import { walkRendered } from "../vector/svg-walk";
import {
  getAttr,
  parseXml,
  serializeXml,
  setAttr,
  type XmlElement,
} from "../vector/xml";

/**
 * Ancho renderizado (en px de escenario) con el que FFDec dibuja un trazo fino: Flash pinta los
 * trazos finos con al menos 1 px de pantalla y FFDec los ensancha a 1 px de escenario
 * (`stroke-width = 1 / escala acumulada`, de ahí valores como 1,1111 = 1 / 0,9).
 */
const FFDEC_HAIRLINE = 1;
const FFDEC_TOLERANCE = 0.03;

/**
 * Lleva los trazos finos del SVG de FFDec a la misma regla que el pipeline: `1 / scale` px de
 * escenario (1 px de la imagen final). Son dos pasos: los anchos por debajo de ese mínimo los
 * sube `fixHairlines` (la regla del sprint 07) y los que FFDec ya ensanchó a 1 px de escenario
 * se reajustan a `1 / scale`. Un elemento alcanzado con escalas distintas (la misma definición
 * en varios `<use>`) conserva el primer contexto.
 */
export function normalizeFfdecHairlines(svg: string, scale: number): string {
  if (!svg.includes("stroke-width")) return svg;
  let s = fixHairlines(svg, scale);
  const doc = parseXml(s);
  const plan = new Map<XmlElement, number>();
  walkRendered(doc.root, (el, m) => {
    if (plan.has(el)) return;
    const w = Number(getAttr(el, "stroke-width"));
    if (!Number.isFinite(w)) return;
    const acc = areaScale(m);
    if (acc <= 0) return;
    if (Math.abs(w * acc - FFDEC_HAIRLINE) <= FFDEC_TOLERANCE) {
      plan.set(el, 1 / scale / acc);
    }
  });
  if (plan.size === 0) return s;
  for (const [el, w] of plan) setAttr(el, "stroke-width", formatNumber(w));
  s = serializeXml(doc);
  return s;
}

export interface StageCanvas {
  /** px de escenario */
  width: number;
  height: number;
  /** posición del (0,0) del símbolo, px de escenario */
  originX: number;
  originY: number;
}

const HEAD = 4096;

/**
 * Sustituye el tamaño del lienzo y la posición del (0,0) del símbolo en un SVG de FFDec
 * (`<svg width height>` y el `<g transform="matrix(1, 0, 0, 1, tx, ty)">` que lo envuelve).
 */
export function retargetCanvas(svg: string, c: StageCanvas): string {
  const head = svg.slice(0, HEAD);
  const root = /<svg\b[^>]*>/.exec(head);
  if (!root) throw new Error("retargetCanvas: sin elemento <svg>");
  let tag = root[0];
  tag = tag.replace(/\swidth="[^"]*"/, "").replace(/\sheight="[^"]*"/, "");
  tag = tag.replace(/\sviewBox="[^"]*"/, "");
  tag = tag.replace(
    /<svg\b/,
    `<svg width="${formatNumber(c.width)}px" height="${formatNumber(c.height)}px"`,
  );
  const at = root.index ?? 0;
  const rest = head.slice(at + root[0].length);
  const wrap =
    /^(\s*<g\b[^>]*\stransform=")matrix\(\s*1(?:\.0)?\s*,\s*0(?:\.0)?\s*,\s*0(?:\.0)?\s*,\s*1(?:\.0)?\s*,\s*[^,)]*,\s*[^)]*\)(")/.exec(
      rest,
    );
  if (!wrap) {
    throw new Error("retargetCanvas: el SVG no tiene el envoltorio esperado");
  }
  const newWrap = `${wrap[1]}matrix(1, 0, 0, 1, ${formatNumber(c.originX)}, ${formatNumber(c.originY)})${wrap[2]}`;
  return (
    svg.slice(0, at) +
    tag +
    newWrap +
    rest.slice(wrap[0].length) +
    svg.slice(HEAD)
  );
}

/**
 * Amplía el lienzo de un SVG de fotograma raíz de FFDec: FFDec lo recorta al escenario del SWF,
 * pero arakne (y nuestras salidas) conservan lo que sobresale. Se añade un `viewBox` con `pad` px
 * de margen por cada lado y se devuelve el SVG con el lienzo mayor.
 */
export function expandRootCanvas(svg: string, pad: number): string {
  const head = svg.slice(0, HEAD);
  const root = /<svg\b[^>]*>/.exec(head);
  if (!root) throw new Error("expandRootCanvas: sin elemento <svg>");
  const tag = root[0];
  const num = (name: string): number | undefined => {
    const v = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
    const n = v === undefined ? Number.NaN : Number.parseFloat(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const w = num("width");
  const h = num("height");
  if (w === undefined || h === undefined || /\sviewBox="/.test(tag)) return svg;
  const next = tag
    .replace(/\swidth="[^"]*"/, ` width="${formatNumber(w + 2 * pad)}px"`)
    .replace(/\sheight="[^"]*"/, ` height="${formatNumber(h + 2 * pad)}px"`)
    .replace(
      /<svg\b/,
      `<svg viewBox="${formatNumber(-pad)} ${formatNumber(-pad)} ${formatNumber(w + 2 * pad)} ${formatNumber(h + 2 * pad)}"`,
    );
  const at = root.index ?? 0;
  return svg.slice(0, at) + next + svg.slice(at + tag.length);
}
