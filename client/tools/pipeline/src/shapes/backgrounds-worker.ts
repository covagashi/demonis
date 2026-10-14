import fs from "node:fs";
import path from "node:path";

import { encodeWebpRaw, WEBP_BACKGROUND } from "../atlas/webp";
import { directBitmap } from "../raster/direct";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";

export interface BackgroundItem {
  abs: string;
  id: string;
  /** WebP de salida (absoluta) */
  outAbs: string;
}

export interface BackgroundMetaOut {
  id: string;
  originPx: [number, number];
  sizePx: [number, number];
  bitmapPx: [number, number];
}

export type BackgroundResult =
  | ({ ok: true } & BackgroundMetaOut)
  | { ok: false; id: string; error: string };

/**
 * Un `frigost_backgrounds/<id>.swf` es una forma con un `DefineBitsLossless2`: se extrae el
 * bitmap a resolución nativa, sin pasar por SVG, y se guarda como WebP.
 */
export async function run(item: BackgroundItem): Promise<BackgroundResult> {
  try {
    const sw = parseSwf(fs.readFileSync(item.abs), { wantActions: false });
    const d = await directBitmap(sw, sw.root);
    if (!d) {
      return {
        ok: false,
        id: item.id,
        error: "no es una forma rellena solo con un bitmap",
      };
    }
    ensureDir(path.dirname(item.outAbs));
    fs.writeFileSync(
      item.outAbs,
      await encodeWebpRaw(
        { data: d.image.rgba, width: d.image.width, height: d.image.height },
        WEBP_BACKGROUND,
      ),
    );
    return {
      ok: true,
      id: item.id,
      originPx: d.originPx,
      sizePx: d.sizePx,
      bitmapPx: d.bitmapPx,
    };
  } catch (e) {
    return {
      ok: false,
      id: item.id,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
