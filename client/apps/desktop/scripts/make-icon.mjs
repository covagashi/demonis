/**
 * Rasteriza `build/icon.svg` a `build/icon.png` (1024x1024) con `@resvg/resvg-js`.
 * electron-builder deriva de ese PNG los `.ico`, `.icns` y los PNG de Linux.
 * Uso: `node apps/desktop/scripts/make-icon.mjs` (solo al cambiar el SVG; el PNG está versionado).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Resvg } from "@resvg/resvg-js";

const svgPath = fileURLToPath(new URL("../build/icon.svg", import.meta.url));
const pngPath = fileURLToPath(new URL("../build/icon.png", import.meta.url));
const png = new Resvg(readFileSync(svgPath), {
  fitTo: { mode: "width", value: 1024 },
}).render();
writeFileSync(pngPath, png.asPng());
process.stdout.write(`icon.png ${png.width}x${png.height}\n`);
