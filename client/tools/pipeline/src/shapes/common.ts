import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import { PIPELINE_VERSION } from "../config";

/** Escala de raster del pipeline (C6: `scales: [2]`). */
export const SCALE = 2;

/**
 * Etiqueta de formato de las cachés de `shapes-*`: versión del pipeline más un hash del código
 * que produce las texturas (SWF, vector, raster y `shapes/common.ts`) y de los ficheros propios
 * de cada etapa (`extra`, relativos a `src/`), de modo que cualquier cambio de esos ficheros
 * invalida la caché sin tener que acordarse de subir nada.
 */
export function shapesCacheTag(extra: string[] = []): string {
  const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files: string[] = [];
  for (const d of ["swf", "vector", "raster"]) {
    for (const f of fs.readdirSync(path.join(src, d))) {
      // arakne.ts solo lanza PHP: sus SVG tienen caché propia por sha1 del SWF. resvg.ts sí cuenta
      // (sprint 10): sanea y corrige filtros, así que cambiarlo cambia lo que se pinta
      if (f.endsWith(".ts") && f !== "arakne.ts")
        files.push(path.join(src, d, f));
    }
  }
  files.push(path.join(src, "shapes", "common.ts"));
  // sprint 10: la configuración (escala, límites) y los parches de arakne (`php/`) también cambian lo que se renderiza
  files.push(path.join(src, "config.ts"));
  const php = path.resolve(src, "..", "php");
  for (const f of ["swf-extract.php", "tick.php", "spell-tick.php"]) {
    files.push(path.join(php, f));
  }
  for (const f of fs.readdirSync(path.join(php, "overrides"))) {
    if (f.endsWith(".php")) files.push(path.join(php, "overrides", f));
  }
  for (const e of extra) files.push(path.join(src, e));
  files.sort();
  const h = createHash("sha1");
  for (const f of files)
    h.update(f.slice(src.length)).update(fs.readFileSync(f));
  return `${PIPELINE_VERSION}-s${h.digest("hex").slice(0, 8)}`;
}

export interface TrimmedPng {
  png: Buffer;
  /** tamaño del PNG recortado */
  width: number;
  height: number;
  /** tamaño original */
  fullWidth: number;
  fullHeight: number;
  /** posición del recorte dentro del original */
  x: number;
  y: number;
  /** sin ningún píxel con alfa */
  empty: boolean;
}

/** Recorta un PNG a la caja de los píxeles con alfa > 0. */
export async function trimPng(png: Buffer): Promise<TrimmedPng> {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if ((data[row + x * 4 + 3] as number) !== 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  if (x1 < 0) {
    const one = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    return {
      png: one,
      width: 1,
      height: 1,
      fullWidth: w,
      fullHeight: h,
      x: 0,
      y: 0,
      empty: true,
    };
  }
  if (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1) {
    return {
      png,
      width: w,
      height: h,
      fullWidth: w,
      fullHeight: h,
      x: 0,
      y: 0,
      empty: false,
    };
  }
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const cropped = await sharp(data, {
    raw: { width: w, height: h, channels: 4 },
  })
    .extract({ left: x0, top: y0, width: cw, height: ch })
    .png({ compressionLevel: 6 })
    .toBuffer();
  return {
    png: cropped,
    width: cw,
    height: ch,
    fullWidth: w,
    fullHeight: h,
    x: x0,
    y: y0,
    empty: false,
  };
}

/** ¿El SVG contiene algo que se dibuje? (trazados, imágenes, formas básicas, texto) */
export function svgHasContent(svg: string): boolean {
  return /<(path|image|rect|circle|ellipse|line|polygon|polyline|text)\b/.test(
    svg,
  );
}
