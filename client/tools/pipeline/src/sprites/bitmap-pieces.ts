/**
 * Piezas rellenas solo de bitmap que arakne/swf 0.5.3 deja vacías (sprint 10, T5). En 50 sprites
 * (casi todos `2516` a `2723`) el cuerpo de las animaciones estáticas es una forma con un único
 * relleno de bitmap (`2667.swf`, `c65`: 82x100 px de Flash) y la pieza salía transparente; FFDec y
 * Flash sí la pintan. Se toma el bitmap directamente (`directBitmap`, el mismo camino que los
 * fondos de Frigost, sobre un sprite de un frame que coloca la forma sin transformar) y se escala a
 * la escala de rasterizado.
 *
 * Solo actúa sobre piezas que salieron vacías, así que no cambia nada de lo que arakne ya pinta.
 */
import sharp from "sharp";

import { directBitmap } from "../raster/direct";
import { SCALE, trimPng } from "../shapes/common";
import type { SpriteDef, SwfFile } from "../swf/types";
import { type PieceRequest, type PieceTexture, whiteMask } from "./pieces";

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Textura a escala `SCALE` de una forma rellena solo con un bitmap; `null` si no lo es. */
export async function bitmapPieceTexture(
  sw: SwfFile,
  charId: number,
): Promise<Omit<PieceTexture, "name"> | null> {
  if (sw.characters.get(charId)?.kind !== "shape") return null;
  const holder: SpriteDef = {
    id: 0,
    frameCount: 1,
    frames: [new Map([[1, { depth: 1, characterId: charId, move: false }]])],
    labels: new Map(),
    frameActions: new Map(),
    clipActions: new Map(),
  };
  const d = await directBitmap(sw, holder);
  if (!d) return null;
  const w = Math.max(1, Math.round(d.sizePx[0] * SCALE));
  const h = Math.max(1, Math.round(d.sizePx[1] * SCALE));
  const png = await sharp(d.image.rgba, {
    raw: { width: d.image.width, height: d.image.height, channels: 4 },
  })
    .resize(w, h, { fit: "fill", kernel: "lanczos3" })
    .png()
    .toBuffer();
  const t = await trimPng(png);
  if (t.empty) return null;
  return {
    png: t.png,
    width: t.width,
    height: t.height,
    origin: [
      round3(d.originPx[0] - t.x / SCALE),
      round3(d.originPx[1] - t.y / SCALE),
    ],
  };
}

/**
 * Sustituye en `list` las piezas vacías (y sus máscaras) que son formas rellenas solo de bitmap.
 * Los morphs (`ratio`) no se tocan. Devuelve los nombres sustituidos.
 */
export async function fillBitmapPieces(
  sw: SwfFile,
  list: PieceTexture[],
  requests: readonly PieceRequest[],
): Promise<string[]> {
  const byTex = new Map(requests.map((r) => [r.tex, r]));
  const fixed = new Map<string, Omit<PieceTexture, "name">>();
  for (const t of list) {
    if (!t.empty || t.name.endsWith("m")) continue;
    const r = byTex.get(t.name);
    if (!r || r.ratio !== undefined) continue;
    const b = await bitmapPieceTexture(sw, r.charId);
    if (b) fixed.set(t.name, b);
  }
  for (let i = 0; i < list.length; i++) {
    const t = list[i] as PieceTexture;
    const own = fixed.get(t.name);
    if (own) {
      list[i] = { name: t.name, ...own };
      continue;
    }
    const base = t.name.endsWith("m")
      ? fixed.get(t.name.slice(0, -1))
      : undefined;
    if (base && byTex.get(t.name.slice(0, -1))?.mask) {
      list[i] = { name: t.name, ...base, png: await whiteMask(base.png) };
    }
  }
  return [...fixed.keys()];
}
