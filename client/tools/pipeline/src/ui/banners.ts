/**
 * Etapa `ui-banners` (sprint 15, T6): las ilustraciones de `loadingbanners/` del retrocliente
 * (PNG y JPG, no SWF) a `assets-out/loadingbanners/<n>.webp` para el carrusel del login.
 */

import fs from "node:fs";
import path from "node:path";

import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1, sha1File } from "../util/hash";

export interface BannersResult {
  code: number;
  banners: number;
  errors: string[];
}

const SOURCE = /^(\d+)\.(png|jpe?g)$/i;

/** `<n>.png|jpg` → `<n>.webp`; otros ficheros no cuentan. */
export function bannerName(file: string): string | null {
  const m = SOURCE.exec(file);
  return m === null ? null : `${m[1]}.webp`;
}

export async function stageUiBanners(
  paths: PipelinePaths,
): Promise<BannersResult> {
  const t0 = Date.now();
  const srcDir = path.join(paths.rc, "loadingbanners");
  const outDir = path.join(paths.out, "loadingbanners");
  const cache = path.join(paths.cache, "ui-banners");
  ensureDir(cache);
  ensureDir(outDir);
  // formato de la salida: subir al cambiar el WebP
  const tag = "banners-1";
  const errors: string[] = [];
  const wanted = new Set<string>();
  const files = fs.existsSync(srcDir) ? fs.readdirSync(srcDir).sort() : [];
  for (const file of files) {
    const out = bannerName(file);
    if (out === null) continue;
    wanted.add(out);
    const abs = path.join(srcDir, file);
    const outAbs = path.join(outDir, out);
    const stamp = path.join(
      cache,
      `${sha1(`${tag}:${file}:${await sha1File(abs)}`)}.ok`,
    );
    if (fs.existsSync(outAbs) && fs.existsSync(stamp)) continue;
    try {
      fs.writeFileSync(
        outAbs,
        await encodeWebp(fs.readFileSync(abs), WEBP_ARTWORK),
      );
      fs.writeFileSync(stamp, "");
    } catch (e) {
      errors.push(
        `loadingbanners/${file}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  // Una ilustración que ya no está en el origen sale también de la salida.
  for (const file of fs.readdirSync(outDir)) {
    if (!wanted.has(file)) fs.rmSync(path.join(outDir, file));
  }
  console.log(
    `ui-banners: ${wanted.size} ilustraciones, ${errors.length} errores (${((Date.now() - t0) / 1000).toFixed(1)} s)`,
  );
  for (const e of errors) console.error(`ui-banners: ${e}`);
  return { code: errors.length > 0 ? 1 : 0, banners: wanted.size, errors };
}
