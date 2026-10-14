import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { Resvg } from "@resvg/resvg-js";

import {
  areaScale,
  IDENTITY,
  type Mat,
  mul,
  parseTransform,
} from "../vector/matrix";
import { hrefOf, indexIds, MAX_DEPTH, useMatrix } from "../vector/svg-walk";
import {
  elementChildren,
  getAttr,
  parseXml,
  type XmlElement,
} from "../vector/xml";

export interface Rasterized {
  png: Buffer;
  width: number;
  height: number;
}

const REGIONLESS_FILTER =
  /<filter id="([^"]+)" filterUnits="userSpaceOnUse">([\s\S]*?)<\/filter>/g;

/** Uso de un filtro: tamaño del `<use>` que lo lleva y su escala acumulada. */
interface FilterUse {
  w: number;
  h: number;
  scale: number;
}

/** Cada `filter="url(#id)"` alcanzado al dibujar, con el tamaño y la escala de su elemento. */
function filterUses(svg: string): Map<string, FilterUse[]> {
  const doc = parseXml(svg);
  const ids = indexIds(doc.root);
  const out = new Map<string, FilterUse[]>();
  const walk = (el: XmlElement, parent: Mat, depth: number): void => {
    if (depth > MAX_DEPTH || el.tag === "defs") return;
    const m = mul(
      parent,
      el.tag === "use"
        ? useMatrix(el)
        : parseTransform(getAttr(el, "transform")),
    );
    const f = /^url\(#([^)]+)\)$/.exec(getAttr(el, "filter") ?? "");
    if (f) {
      const l = out.get(f[1] as string) ?? [];
      l.push({
        w: Number(getAttr(el, "width") ?? Number.NaN),
        h: Number(getAttr(el, "height") ?? Number.NaN),
        scale: areaScale(m),
      });
      out.set(f[1] as string, l);
    }
    if (el.tag === "use") {
      const id = hrefOf(el);
      const target = id === undefined ? undefined : ids.get(id);
      if (target) walk(target, m, depth + 1);
      return;
    }
    for (const c of elementChildren(el)) walk(c, m, depth + 1);
  };
  walk(doc.root, IDENTITY, 0);
  return out;
}

/**
 * Margen que necesita el filtro alrededor del elemento, en unidades de usuario del elemento:
 * los núcleos de `feConvolveMatrix` van en píxeles de salida (se dividen por la escala total),
 * `feGaussianBlur` y `feOffset` en unidades de usuario.
 */
function filterMargin(body: string, pxPerUnit: number): number {
  let px = 0;
  for (const o of body.matchAll(/order="(\d+)(?: (\d+))?"/g))
    px += (Math.max(Number(o[1]), Number(o[2] ?? o[1])) - 1) / 2;
  let units = 0;
  for (const g of body.matchAll(/stdDeviation="([\d.]+)(?: ([\d.]+))?"/g))
    units += 3 * Math.max(Number(g[1]), Number(g[2] ?? g[1]));
  for (const o of body.matchAll(/<feOffset\b[^>]*>/g)) {
    const dx = Number(/\bdx="([^"]+)"/.exec(o[0])?.[1] ?? 0);
    const dy = Number(/\bdy="([^"]+)"/.exec(o[0])?.[1] ?? 0);
    units += Math.max(Math.abs(dx), Math.abs(dy));
  }
  return (px + 2) / pxPerUnit + units;
}

const round = (v: number): string => String(Math.round(v * 1000) / 1000);

/**
 * arakne/swf emite `<filter filterUnits="userSpaceOnUse">` SIN región (x, y, width, height) cuando
 * el filtro de Flash se traduce a `feConvolveMatrix` (desenfoques de radio <= 9, identidad 1x1,
 * sombras y resplandores pequeños). resvg 2.6.2 hace `panic` con ellos (`geom.rs:27`, `unwrap`
 * sobre `None`) y tumba todo el proceso (medido en `o6.swf` 2747 y `artworks/servers/21.swf`).
 *
 * Se les da la región que arakne da a los filtros gaussianos: el rectángulo `0,0,width,height`
 * del `<use>` que los lleva (los bounds del símbolo incluido), ampliado con el margen del
 * desenfoque y del desplazamiento. Si no hay `<use>` con tamaño que lo referencie, se quitan el
 * filtro y sus referencias (comportamiento anterior a la revisión T8, que dejaba sombras duras).
 */
export function fixRegionlessFilters(svg: string, scale = 1): string {
  if (!svg.includes("<filter ")) return svg;
  const found = [...svg.matchAll(REGIONLESS_FILTER)];
  if (found.length === 0) return svg;
  const uses = filterUses(svg);
  const strip: string[] = [];
  let out = svg.replace(REGIONLESS_FILTER, (all, id: string, body: string) => {
    const l = uses.get(id) ?? [];
    const ok = l.filter(
      (u) => Number.isFinite(u.w) && Number.isFinite(u.h) && u.scale > 0,
    );
    if (ok.length === 0 || ok.length !== l.length) {
      strip.push(id);
      return "";
    }
    const w = Math.max(...ok.map((u) => u.w));
    const h = Math.max(...ok.map((u) => u.h));
    const m = Math.max(...ok.map((u) => filterMargin(body, u.scale * scale)));
    return all.replace(
      'filterUnits="userSpaceOnUse">',
      `filterUnits="userSpaceOnUse" x="${round(-m)}" y="${round(-m)}" width="${round(w + 2 * m)}" height="${round(h + 2 * m)}">`,
    );
  });
  for (const id of strip) out = out.split(` filter="url(#${id})"`).join("");
  return out;
}

/** Versión anterior: quita todos los filtros sin región (la conserva el test de saneado). */
export function stripRegionlessFilters(svg: string): string {
  if (!svg.includes("<filter ")) return svg;
  const ids = [...svg.matchAll(REGIONLESS_FILTER)].map((m) => m[1] as string);
  if (ids.length === 0) return svg;
  let out = svg.replace(REGIONLESS_FILTER, "");
  for (const id of ids) out = out.split(` filter="url(#${id})"`).join("");
  return out;
}

function renderInProcess(svg: string, scale: number): Rasterized {
  const img = new Resvg(svg, {
    fitTo: { mode: "zoom", value: scale },
    font: { loadSystemFonts: false },
  }).render();
  return {
    png: Buffer.from(img.asPng()),
    width: img.width,
    height: img.height,
  };
}

const CHILD = fileURLToPath(new URL("./resvg-child.cjs", import.meta.url));

/** Pinta en un proceso hijo; `null` si resvg aborta (panic) o no sale un PNG. */
function renderInChild(svg: string, scale: number): Rasterized | null {
  const r = spawnSync(process.execPath, [CHILD, String(scale)], {
    input: svg,
    maxBuffer: 1 << 30,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const png = r.stdout;
  if (
    r.status !== 0 ||
    !png ||
    png.length < 24 ||
    png.readUInt32BE(12) !== 0x49484452
  )
    return null;
  return { png, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/**
 * SVG -> PNG con resvg. `scale` es el zoom (2 = escala base del pipeline). Sin fuentes del
 * sistema, para que el resultado no dependa del PC.
 *
 * Si el SVG trae filtros sin región, se pinta con `fixRegionlessFilters` en un proceso hijo: aun
 * con región, resvg 2.6.2 hace `panic` con alguna combinación de filtros (medido en 2 artworks
 * de la revisión T8) y el panic tumbaría la etapa entera. Si el hijo falla, se pinta aquí con
 * los filtros sin región quitados (`stripRegionlessFilters`).
 */
export function rasterize(svg: string, scale: number): Rasterized {
  const fixed = fixRegionlessFilters(svg, scale);
  if (fixed === svg) return renderInProcess(svg, scale);
  return (
    renderInChild(fixed, scale) ??
    renderInProcess(stripRegionlessFilters(svg), scale)
  );
}
