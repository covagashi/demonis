import fs from "node:fs";
import path from "node:path";

import {
  type AtlasInput,
  type PackOptions,
  packTextures,
  renderPage,
} from "../atlas/pack";
import { pixiSheet } from "../atlas/pixi-sheet";
import { encodeWebpRaw } from "../atlas/webp";
import { ensureDir } from "../util/fs";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";

export interface WriteAtlasOpts {
  /** directorio de salida (se crea) */
  outDir: string;
  /** nombre base: `ground` produce `ground-0.webp`, `ground-0.json`... */
  baseName: string;
  inputs: AtlasInput[];
  webp: { quality: number; alphaQuality: number; effort: number };
  /** directorio donde se guardan las huellas de página */
  cacheDir: string;
  /** escala de `meta.scale` (por defecto "2") */
  scale?: string;
  /** distingue versiones del código en la huella (etiqueta de caché) */
  tag: string;
  /** una sola página y sin sufijo de página (`items/15-64.webp`); falla si no cabe */
  singlePage?: boolean;
  /** páginas que se codifican a la vez (por defecto 1; cada una usa ~150 MB) */
  concurrency?: number;
  /** tamaño de página y páginas abiertas (por defecto 4.096 y todas; ver `PackOptions`) */
  pack?: PackOptions;
}

export interface WriteAtlasResult {
  /** nombres de los JSON escritos, en orden (`ground-0.json`...) */
  sheets: string[];
  pages: number;
  textures: number;
  /** páginas que se saltaron por tener ya el mismo contenido */
  skipped: number;
}

/**
 * Empaqueta y escribe un atlas como spritesheets de PixiJS. Cada página se vuelve a escribir
 * solo si su huella (diseño + contenido de las texturas + etiqueta) cambió o falta el fichero.
 */
export async function writeAtlas(
  opts: WriteAtlasOpts,
): Promise<WriteAtlasResult> {
  ensureDir(opts.outDir);
  ensureDir(opts.cacheDir);
  const pages = packTextures(opts.inputs, opts.pack);
  if (opts.singlePage && pages.length > 1) {
    throw new Error(
      `${opts.baseName}: no cabe en una sola página (${pages.length})`,
    );
  }
  const sheets: string[] = pages.map(
    (_, n) => `${opts.baseName}${opts.singlePage ? "" : `-${n}`}.json`,
  );
  let skipped = 0;
  const work = pages.map((page, n) => async (): Promise<void> => {
    const suffix = opts.singlePage ? "" : `-${n}`;
    const imageName = `${opts.baseName}${suffix}.webp`;
    const jsonName = `${opts.baseName}${suffix}.json`;
    const imagePath = path.join(opts.outDir, imageName);
    const jsonPath = path.join(opts.outDir, jsonName);
    const hashPath = path.join(
      opts.cacheDir,
      `${path.basename(opts.outDir)}-${opts.baseName}${suffix}.hash`,
    );
    const sheet = pixiSheet(page, imageName, opts.scale ?? "2");
    const fp = sha1(
      stableStringify({
        tag: opts.tag,
        webp: opts.webp,
        sheet,
        content: page.entries.map(
          (e) =>
            `${e.input.name}:${e.input.fp ?? (e.input.png ? sha1(e.input.png) : "")}`,
        ),
      }),
    );
    if (
      fs.existsSync(imagePath) &&
      fs.existsSync(hashPath) &&
      fs.readFileSync(hashPath, "utf8") === fp
    ) {
      fs.writeFileSync(jsonPath, stableStringify(sheet));
      skipped++;
      return;
    }
    const raw = await renderPage(page);
    fs.writeFileSync(
      imagePath,
      await encodeWebpRaw(
        { data: raw.rgba, width: raw.width, height: raw.height },
        opts.webp,
      ),
    );
    fs.writeFileSync(jsonPath, stableStringify(sheet));
    fs.writeFileSync(hashPath, fp);
  });
  await runLimited(work, Math.max(1, opts.concurrency ?? 1));
  // páginas sobrantes de una ejecución anterior con más páginas
  for (const f of opts.singlePage ? [] : fs.readdirSync(opts.outDir)) {
    const m = f.match(new RegExp(`^${opts.baseName}-(\\d+)\\.(webp|json)$`));
    if (m && Number(m[1]) >= pages.length) {
      fs.rmSync(path.join(opts.outDir, f), { force: true });
      fs.rmSync(
        path.join(
          opts.cacheDir,
          `${path.basename(opts.outDir)}-${opts.baseName}-${m[1]}.hash`,
        ),
        {
          force: true,
        },
      );
    }
  }
  return {
    sheets,
    pages: pages.length,
    textures: opts.inputs.length,
    skipped,
  };
}

/** Ejecuta las tareas con como mucho `limit` a la vez; propaga el primer error. */
async function runLimited(
  tasks: (() => Promise<void>)[],
  limit: number,
): Promise<void> {
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < tasks.length) {
      const t = tasks[next++];
      if (t) await t();
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, lane),
  );
}
