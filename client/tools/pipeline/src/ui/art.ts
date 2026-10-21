/**
 * Etapa `ui-art` (sprint 15, T6): imágenes de las pantallas previas al juego.
 * - Las ilustraciones de `loadingbanners/` del retrocliente (PNG y JPG, no SWF) a
 *   `assets-out/loadingbanners/<n>.webp` para el carrusel del login.
 * - El arte de cada servidor (`artworks/servers/<id>.webp`, de `shapes-artworks`) recortado a su
 *   contenido en `assets-out/ui/servers/<id>.webp`: el frame 1 trae mucho margen transparente
 *   (en el 601, 223×290 dentro de 735×793). Va aparte para no tocar la caché de formas.
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { encodeWebp, WEBP_ARTWORK } from "../atlas/webp";
import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1, sha1File } from "../util/hash";

export interface UiArtResult {
  code: number;
  banners: number;
  servers: number;
  errors: string[];
}

const SOURCE = /^(\d+)\.(png|jpe?g)$/i;

/** `<n>.png|jpg` → `<n>.webp`; otros ficheros no cuentan. */
export function bannerName(file: string): string | null {
  const m = SOURCE.exec(file);
  return m === null ? null : `${m[1]}.webp`;
}

export async function stageUiArt(paths: PipelinePaths): Promise<UiArtResult> {
  const t0 = Date.now();
  const srcDir = path.join(paths.rc, "loadingbanners");
  const outDir = path.join(paths.out, "loadingbanners");
  const cache = path.join(paths.cache, "ui-art");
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
  const servers = await trimServers(paths, cache, errors);
  console.log(
    `ui-art: ${wanted.size} ilustraciones, ${servers} servidores, ${errors.length} errores (${((Date.now() - t0) / 1000).toFixed(1)} s)`,
  );
  for (const e of errors) console.error(`ui-art: ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    banners: wanted.size,
    servers,
    errors,
  };
}

/** `artworks/servers/<id>.webp` recortado a su contenido en `ui/servers/<id>.webp`. */
async function trimServers(
  paths: PipelinePaths,
  cache: string,
  errors: string[],
): Promise<number> {
  const srcDir = path.join(paths.out, "artworks", "servers");
  const outDir = path.join(paths.out, "ui", "servers");
  ensureDir(outDir);
  const tag = "servers-trim-1";
  const files = fs.existsSync(srcDir)
    ? fs
        .readdirSync(srcDir)
        .filter((f) => f.endsWith(".webp"))
        .sort()
    : [];
  for (const file of files) {
    const abs = path.join(srcDir, file);
    const outAbs = path.join(outDir, file);
    const stamp = path.join(
      cache,
      `${sha1(`${tag}:${file}:${await sha1File(abs)}`)}.ok`,
    );
    if (fs.existsSync(outAbs) && fs.existsSync(stamp)) continue;
    try {
      const png = await sharp(abs).trim().png().toBuffer();
      fs.writeFileSync(outAbs, await encodeWebp(png, WEBP_ARTWORK));
      fs.writeFileSync(stamp, "");
    } catch (e) {
      // Un artwork vacío (1×1 transparente) no se puede recortar: se copia tal cual.
      fs.copyFileSync(abs, outAbs);
      if (!(e instanceof Error && /bad extract area|trim/i.test(e.message))) {
        errors.push(
          `artworks/servers/${file}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }
  for (const file of fs.readdirSync(outDir)) {
    if (!files.includes(file)) fs.rmSync(path.join(outDir, file));
  }
  return files.length;
}
