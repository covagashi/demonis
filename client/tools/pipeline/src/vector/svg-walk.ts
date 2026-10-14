import { IDENTITY, type Mat, mul, parseTransform } from "./matrix";
import { elementChildren, getAttr, type XmlElement } from "./xml";

export const MAX_DEPTH = 64;

/** Destino de `xlink:href="#id"` / `href="#id"`. */
export function hrefOf(el: XmlElement): string | undefined {
  const h = getAttr(el, "xlink:href") ?? getAttr(el, "href");
  return h?.startsWith("#") ? h.slice(1) : undefined;
}

/** Matriz que un `<use>` aplica a su destino (transform y desplazamiento x, y). */
export function useMatrix(el: XmlElement): Mat {
  const x = Number(getAttr(el, "x") ?? 0);
  const y = Number(getAttr(el, "y") ?? 0);
  const t = parseTransform(getAttr(el, "transform"));
  return x === 0 && y === 0 ? t : mul(t, [1, 0, 0, 1, x, y]);
}

export function indexIds(root: XmlElement): Map<string, XmlElement> {
  const ids = new Map<string, XmlElement>();
  const visit = (el: XmlElement): void => {
    const id = getAttr(el, "id");
    if (id !== undefined && !ids.has(id)) ids.set(id, el);
    for (const c of elementChildren(el)) visit(c);
  };
  visit(root);
  return ids;
}

/**
 * Recorre lo que se dibuja (sin entrar en `<defs>`, salvo a través de `<use>`) con la
 * matriz acumulada de cada elemento, sin contar la escala de raster. Un elemento
 * alcanzado por varios `<use>` se visita una vez por cada uno.
 */
export function walkRendered(
  root: XmlElement,
  visit: (el: XmlElement, m: Mat) => void,
): void {
  const ids = indexIds(root);
  const walk = (el: XmlElement, parent: Mat, depth: number): void => {
    if (depth > MAX_DEPTH || el.tag === "defs") return;
    if (el.tag === "use") {
      const id = hrefOf(el);
      const target = id === undefined ? undefined : ids.get(id);
      if (target) walk(target, mul(parent, useMatrix(el)), depth + 1);
      return;
    }
    const m = mul(parent, parseTransform(getAttr(el, "transform")));
    visit(el, m);
    for (const c of elementChildren(el)) walk(c, m, depth + 1);
  };
  walk(root, IDENTITY, 0);
}
