import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PIPELINE_VERSION } from "../config";
import { shapesCacheTag } from "../shapes/common";

const here = path.dirname(fileURLToPath(import.meta.url));
const SPELL_FILES = [
  "sprites/types.ts",
  "sprites/flatten.ts",
  "sprites/script.ts",
  "sprites/reach.ts",
  "sprites/build.ts",
  "sprites/playback.ts",
  "sprites/pieces.ts",
  "sprites/tick-render.ts",
  "swf/button.ts",
  "spells/bake.ts",
  "spells/anchor.ts",
  "spells/symbols.ts",
];

/**
 * Etiqueta de formato de las cachés de `spells`: incluye el código del aplanado, el análisis, la
 * simulación y el rasterizado (heredado de `shapesCacheTag`) y los scripts PHP, de modo que
 * cualquier cambio invalida lo cacheado.
 */
export function spellsCacheTag(): string {
  const h = createHash("sha1");
  h.update(shapesCacheTag(SPELL_FILES));
  const php = path.join(here, "..", "..", "php");
  for (const f of [
    path.join(php, "spell-tick.php"),
    path.join(php, "swf-extract.php"),
    path.join(php, "overrides", "InnerFilters.php"),
    path.join(here, "..", "raster", "resvg.ts"),
  ]) {
    h.update(fs.readFileSync(f, "utf8"));
  }
  return `${PIPELINE_VERSION}-sp${h.digest("hex").slice(0, 8)}`;
}
