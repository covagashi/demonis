import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PIPELINE_VERSION } from "../config";
import { shapesCacheTag } from "../shapes/common";

const here = path.dirname(fileURLToPath(import.meta.url));
const SPRITE_FILES = [
  "sprites/types.ts",
  "sprites/flatten.ts",
  "sprites/script.ts",
  "sprites/reach.ts",
  "sprites/annotate.ts",
  "sprites/build.ts",
  "sprites/parts.ts",
  "sprites/pieces.ts",
  "sprites/playback.ts",
  "sprites/baked.ts",
  "sprites/tick-render.ts",
  "swf/button.ts",
];

/**
 * Etiqueta de formato de las cachés de `sprites`: incluye el código del aplanado, el análisis y el
 * rasterizado (heredado de `shapesCacheTag`) y el script PHP de ticks, de modo que cualquier cambio
 * invalida lo cacheado.
 */
export function spritesCacheTag(): string {
  const h = createHash("sha1");
  h.update(shapesCacheTag(SPRITE_FILES));
  const php = path.join(here, "..", "..", "php");
  for (const f of [
    path.join(php, "tick.php"),
    path.join(php, "swf-extract.php"),
    path.join(php, "overrides", "InnerFilters.php"),
    path.join(here, "..", "raster", "resvg.ts"),
  ]) {
    h.update(fs.readFileSync(f, "utf8"));
  }
  return `${PIPELINE_VERSION}-p${h.digest("hex").slice(0, 8)}`;
}
