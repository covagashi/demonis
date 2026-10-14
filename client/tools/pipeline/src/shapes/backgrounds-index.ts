import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/** Entrada de `OUT/backgrounds/index.json` (ampliación de C6, sprint 07). */
export interface BackgroundEntry {
  file: string;
  /** posición del (0,0) del símbolo dentro de la imagen, en px de Flash */
  originPx: [number, number];
  /** tamaño que ocupa en el mundo, en px de Flash */
  sizePx: [number, number];
  /** resolución real, solo si difiere de `sizePx * 2` */
  bitmapPx?: [number, number];
}

const partsDir = (paths: PipelinePaths): string =>
  path.join(paths.cache, "shapes", "bg-index");

/** Guarda la parte del índice que produce una etapa y regenera el índice completo. */
export function writeBackgroundIndexPart(
  paths: PipelinePaths,
  part: string,
  entries: Record<string, BackgroundEntry>,
): void {
  ensureDir(partsDir(paths));
  fs.writeFileSync(
    path.join(partsDir(paths), `${part}.json`),
    stableStringify(entries),
  );
  // La biblioteca de suelos y frigost_backgrounds comparten ids en 4 casos (20694-20697): el fondo de
  // frigost_backgrounds conserva la clave del id y el de la biblioteca pasa a `ground/<id>`.
  const all: Record<string, BackgroundEntry> = {};
  const parts = fs.readdirSync(partsDir(paths)).sort();
  parts.sort(
    (a, b) => Number(b === "frigost.json") - Number(a === "frigost.json"),
  );
  for (const f of parts) {
    const p = JSON.parse(
      fs.readFileSync(path.join(partsDir(paths), f), "utf8"),
    ) as Record<string, BackgroundEntry>;
    for (const [id, e] of Object.entries(p)) {
      all[id in all ? `ground/${id}` : id] = e;
    }
  }
  ensureDir(path.join(paths.out, "backgrounds"));
  fs.writeFileSync(
    path.join(paths.out, "backgrounds", "index.json"),
    stableStringify(all),
  );
}
