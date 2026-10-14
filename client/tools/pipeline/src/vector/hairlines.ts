import { areaScale, formatNumber } from "./matrix";
import {
  hrefOf,
  indexIds,
  MAX_DEPTH,
  useMatrix,
  walkRendered,
} from "./svg-walk";
import {
  cloneElement,
  elementChildren,
  getAttr,
  parseXml,
  removeAttr,
  serializeXml,
  setAttr,
  type XmlDoc,
  type XmlElement,
} from "./xml";

/**
 * Escalas acumuladas por elemento con `stroke-width`, una por cada contexto de
 * dibujo (cada `<use>` que lo alcanza cuenta como un contexto distinto).
 */
function collectContexts(root: XmlElement): Map<XmlElement, number[]> {
  const found = new Map<XmlElement, number[]>();
  walkRendered(root, (el, m) => {
    if (getAttr(el, "stroke-width") === undefined) return;
    const l = found.get(el) ?? [];
    l.push(areaScale(m));
    found.set(el, l);
  });
  return found;
}

/** Sustituye cada `<use>` por un `<g>` con una copia del destino (contextos únicos). */
function inlineUses(doc: XmlDoc): void {
  const ids = indexIds(doc.root);
  const inline = (el: XmlElement, depth: number): void => {
    if (depth > MAX_DEPTH || el.tag === "defs") return;
    el.children = el.children.map((c) => {
      if (typeof c === "string") return c;
      if (c.tag === "use") {
        const id = hrefOf(c);
        const target = id === undefined ? undefined : ids.get(id);
        if (!target) return c;
        const copy = cloneElement(target);
        removeAttr(copy, "id");
        const m = useMatrix(c);
        const g: XmlElement = {
          tag: "g",
          attrs: [["transform", `matrix(${m.map(formatNumber).join(", ")})`]],
          children: [copy],
        };
        inline(g, depth + 1);
        return g;
      }
      inline(c, depth + 1);
      return c;
    });
  };
  inline(doc.root, 0);
  // los grupos de `defs` solo servían a los `<use>` que acabamos de expandir
  for (const d of elementChildren(doc.root)) {
    if (d.tag !== "defs") continue;
    d.children = d.children.filter(
      (c) => typeof c === "string" || c.tag !== "g",
    );
  }
}

/** Nuevo ancho de trazo para cada contexto; `undefined` si no hay que tocarlo. */
function fixedWidths(w: number, scales: number[], minPx: number): number[] {
  return scales.map((s) => (s > 0 && w * s < minPx ? minPx / s : w));
}

/**
 * Regla de trazos finos del sprint 07 (A §7.1): en Flash un trazo fino se pinta
 * con al menos 1 píxel de pantalla. Por cada elemento con `stroke-width`:
 *
 *     s_acc = sqrt(|det(M)|)   (M: transformaciones de sus ancestros, y de los
 *                               `<use>` que lo alcanzan, sin la escala de raster)
 *     si stroke-width * s_acc < 1 / scale:  stroke-width = (1 / scale) / s_acc
 *
 * Si una definición compartida necesita anchos distintos en dos usos, se
 * expanden los `<use>` para que cada uso tenga su copia.
 */
export function fixHairlines(svg: string, scale: number): string {
  if (!svg.includes("stroke-width")) return svg;
  const minPx = 1 / scale;
  const doc = parseXml(svg);

  const plan = (): Map<XmlElement, number> | "conflict" => {
    const out = new Map<XmlElement, number>();
    for (const [el, scales] of collectContexts(doc.root)) {
      const w = Number(getAttr(el, "stroke-width"));
      if (!Number.isFinite(w)) continue;
      const nw = fixedWidths(w, scales, minPx);
      const first = nw[0] as number;
      if (nw.some((v) => Math.abs(v - first) > 1e-6 * Math.max(1, first))) {
        return "conflict";
      }
      if (first !== w) out.set(el, first);
    }
    return out;
  };

  let p = plan();
  if (p === "conflict") {
    inlineUses(doc);
    p = plan();
    if (p === "conflict")
      throw new Error("fixHairlines: contextos ambiguos tras expandir los use");
  }
  if (p.size === 0) return svg;
  for (const [el, w] of p) setAttr(el, "stroke-width", formatNumber(w));
  return serializeXml(doc);
}
