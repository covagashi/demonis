/**
 * Iconos de la aplicación instalable (sprint 55, T7). Reproducible: dibuja la P como trazado SVG
 * (sin depender de ninguna tipografía) y la rasteriza con ImageMagick 7 (`magick`).
 *
 *   node apps/web/scripts/make-icons.mjs      (desde client/)
 *
 * Escribe en `apps/web/public/icons/`: `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` y
 * `apple-touch-icon.png` (180). Colores de los tokens: madera `#282620`, acento `#ef6b27`.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/icons");
const WOOD = "#282620";
const ACCENT = "#ef6b27";

// P en un lienzo de 512: palo y panza, con el hueco en evenodd; su centro queda en (280, 256).
const P =
  "M170 120 H300 A90 90 0 0 1 300 300 H250 V392 H170 Z M250 190 V230 H298 A20 20 0 0 0 298 190 Z";

/** SVG de 512x512. `scale` encoge la P (la versión maskable deja el margen de seguridad). */
function svg({ rounded, scale }) {
  const body = rounded
    ? `<rect width="512" height="512" fill="${WOOD}"/><rect x="24" y="24" width="464" height="464" rx="96" fill="${ACCENT}"/>`
    : `<rect width="512" height="512" fill="${ACCENT}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${body}<path fill="#fff" fill-rule="evenodd" transform="translate(256 256) scale(${scale}) translate(-280 -256)" d="${P}"/></svg>`;
}

const variants = [
  { file: "icon-192.png", size: 192, rounded: true, scale: 1 },
  { file: "icon-512.png", size: 512, rounded: true, scale: 1 },
  { file: "icon-512-maskable.png", size: 512, rounded: false, scale: 0.8 },
  { file: "apple-touch-icon.png", size: 180, rounded: false, scale: 0.9 },
];

mkdirSync(out, { recursive: true });
for (const v of variants) {
  const svgPath = path.join(out, `.${v.file}.svg`);
  writeFileSync(svgPath, svg(v));
  execFileSync("magick", [
    "-background",
    "none",
    "-density",
    "384",
    svgPath,
    "-resize",
    `${v.size}x${v.size}`,
    "-strip",
    path.join(out, v.file),
  ]);
  rmSync(svgPath);
}
console.log(`iconos escritos en ${out}`);
