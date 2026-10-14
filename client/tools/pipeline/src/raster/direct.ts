import { parseShapeStyles } from "../swf/shape";
import type { Matrix6, SpriteDef, SwfFile } from "../swf/types";
import { IDENTITY, type Mat, mul } from "../vector/matrix";
import { decodeBitmap, type RgbaImage } from "./bitmap";

export interface DirectBitmap {
  image: RgbaImage;
  /** tamaño que ocupa la imagen en el mundo, en px de Flash */
  sizePx: [number, number];
  /** posición del (0,0) del símbolo dentro de la imagen, en px de Flash */
  originPx: [number, number];
  /** resolución real de la imagen en píxeles */
  bitmapPx: [number, number];
  bitmapId: number;
}

interface Leaf {
  shapeId: number;
  m: Mat;
}

/** Redondea a 1 decimal si el error es de redondeo de matriz (742.99 -> 743), si no a 2; sin -0. */
function snap(v: number): number {
  const r1 = Math.round(v * 10) / 10;
  const r = Math.abs(v - r1) < 0.02 ? r1 : Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
}

/** Formas alcanzables desde un frame de un sprite, con la matriz acumulada. */
function collectLeaves(
  sw: SwfFile,
  sprite: SpriteDef,
  frame: number,
  parent: Mat,
  depth: number,
  out: Leaf[],
): boolean {
  if (depth > 8) return false;
  const list = sprite.frames[frame];
  if (!list) return true;
  for (const depthKey of [...list.keys()].sort((a, b) => a - b)) {
    const pr = list.get(depthKey);
    if (!pr || pr.characterId === undefined) continue;
    if (pr.clipDepth !== undefined) return false;
    const ch = sw.characters.get(pr.characterId);
    if (!ch) return false;
    const m = pr.matrix ? mul(parent, pr.matrix as Matrix6) : parent;
    if (ch.kind === "shape") out.push({ shapeId: pr.characterId, m });
    else if (ch.kind === "sprite") {
      if (!collectLeaves(sw, ch.sprite, 0, m, depth + 1, out)) return false;
    } else return false;
  }
  return true;
}

/**
 * Extrae directamente el bitmap de un símbolo que es una forma rellena solo con bitmap
 * (sprint 07, T2), sin pasar por SVG: es el camino de los fondos de Frigost, donde
 * arakne/swf 0.5.3 no pinta las formas cuyo relleno llega en un `NewStyles` interno.
 * Devuelve `null` si el símbolo no es de ese tipo (varias formas, rellenos que no son de
 * bitmap, giros, mosaicos) y el llamador debe usar el camino SVG.
 *
 * `sprite` es el sprite a evaluar (símbolo exportado o la línea de tiempo raíz).
 */
export async function directBitmap(
  sw: SwfFile,
  sprite: SpriteDef,
): Promise<DirectBitmap | null> {
  const leaves: Leaf[] = [];
  if (!collectLeaves(sw, sprite, 0, IDENTITY, 0, leaves)) return null;
  if (leaves.length !== 1) return null;
  const leaf = leaves[0] as Leaf;
  const shape = sw.characters.get(leaf.shapeId);
  if (shape?.kind !== "shape") return null;
  const styles = parseShapeStyles(sw.body, shape.tag, shape.tagOffset);
  const usedIdx =
    styles.usedFills.size > 0
      ? [...styles.usedFills]
      : styles.fills.map((_, i) => i);
  const used = usedIdx.map((i) => styles.fills[i]);
  if (used.length === 0) return null;
  const first = used[0];
  if (
    !first ||
    first.type < 0x40 ||
    first.type > 0x43 ||
    first.bitmapId === undefined ||
    !first.matrix
  ) {
    return null;
  }
  for (const f of used) {
    if (f?.type === undefined || f.type < 0x40 || f.type > 0x43) return null;
    if (f.bitmapId !== first.bitmapId) return null;
    const a = f.matrix as Matrix6;
    const b = first.matrix;
    if (a.some((v, i) => Math.abs(v - (b[i] as number)) > 1e-3)) return null;
  }
  const bm = first.matrix;
  // píxel de bitmap -> px de la forma -> px del símbolo
  const f: Mat = [bm[0] / 20, bm[1] / 20, bm[2] / 20, bm[3] / 20, bm[4], bm[5]];
  const t = mul(leaf.m, f);
  if (Math.abs(t[1]) > 1e-4 || Math.abs(t[2]) > 1e-4 || t[0] <= 0 || t[3] <= 0)
    return null;
  if (Math.abs(leaf.m[1]) > 1e-4 || Math.abs(leaf.m[2]) > 1e-4) return null;

  const image = await decodeBitmap(sw, first.bitmapId);
  const bounds = shape.boundsTwips;
  const x0 = leaf.m[0] * (bounds.xmin / 20) + leaf.m[4];
  const x1 = leaf.m[0] * (bounds.xmax / 20) + leaf.m[4];
  const y0 = leaf.m[3] * (bounds.ymin / 20) + leaf.m[5];
  const y1 = leaf.m[3] * (bounds.ymax / 20) + leaf.m[5];
  // zona del bitmap que cae dentro de la forma (los bounds del SWF suelen pasarse 1-2 px)
  const bx0 = (x0 - t[4]) / t[0];
  const bx1 = (x1 - t[4]) / t[0];
  const by0 = (y0 - t[5]) / t[3];
  const by1 = (y1 - t[5]) / t[3];
  const cx0 = Math.max(0, Math.round(bx0));
  const cy0 = Math.max(0, Math.round(by0));
  const cx1 = Math.min(image.width, Math.round(bx1));
  const cy1 = Math.min(image.height, Math.round(by1));
  if (cx1 <= cx0 || cy1 <= cy0) return null;
  // Si el bitmap no cubre la mayor parte de la forma (70 %), el relleno es un mosaico (o una imagen
  // pequeña sobre fondo estirado) y no se puede sustituir por una sola imagen.
  const coverX = (cx1 - cx0) / (bx1 - bx0);
  const coverY = (cy1 - cy0) / (by1 - by0);
  if (coverX < 0.7 || coverY < 0.7) return null;
  let out = image;
  if (cx0 !== 0 || cy0 !== 0 || cx1 !== image.width || cy1 !== image.height) {
    const w = cx1 - cx0;
    const h = cy1 - cy0;
    const rgba = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      image.rgba.copy(
        rgba,
        y * w * 4,
        ((cy0 + y) * image.width + cx0) * 4,
        ((cy0 + y) * image.width + cx1) * 4,
      );
    }
    out = { rgba, width: w, height: h };
  }
  // lo que realmente cubre el bitmap recortado, en el espacio del símbolo
  const left = t[4] + cx0 * t[0];
  const right = t[4] + cx1 * t[0];
  const top = t[5] + cy0 * t[3];
  const bottom = t[5] + cy1 * t[3];
  return {
    image: out,
    sizePx: [snap(right - left), snap(bottom - top)],
    originPx: [snap(-left), snap(-top)],
    bitmapPx: [out.width, out.height],
    bitmapId: first.bitmapId,
  };
}
