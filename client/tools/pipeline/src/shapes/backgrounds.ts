import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PipelinePaths } from "../config";
import { writeSources } from "../data/common";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import {
  type BackgroundEntry,
  writeBackgroundIndexPart,
} from "./backgrounds-index";
import type {
  BackgroundItem,
  BackgroundMetaOut,
  BackgroundResult,
} from "./backgrounds-worker";
import { shapesCacheTag } from "./common";
import { type IconsOpts, loadCensus, selectFiles } from "./icon-common";
import { dirBytes, mb, pruneOldTags, reportStage } from "./warnings";

const WORKER = fileURLToPath(
  new URL("./backgrounds-worker.ts", import.meta.url),
);

export interface BackgroundsStageResult {
  code: number;
  files: number;
  errors: string[];
}

/** Etapa `shapes-backgrounds`: `frigost_backgrounds/*.swf` a `backgrounds/frigost/<id>.webp`. */
export async function stageShapesBackgrounds(
  paths: PipelinePaths,
  opts: IconsOpts & { jobs: number },
): Promise<BackgroundsStageResult> {
  const t0 = Date.now();
  const census = loadCensus(paths);
  const files = selectFiles(
    census,
    (f) =>
      f.category === "background" &&
      f.sub === "frigost" &&
      f.path.endsWith(".swf"),
    opts,
  );
  const tag = shapesCacheTag(["shapes/backgrounds-worker.ts"]);
  const cacheDir = path.join(paths.cache, "shapes-backgrounds");
  const metaDir = path.join(cacheDir, tag);
  ensureDir(metaDir);
  const sources: Record<string, string> = {};
  const outDir = path.join(paths.out, "backgrounds", "frigost");
  ensureDir(outDir);
  const entries: Record<string, BackgroundEntry> = {};
  const errors: string[] = [];
  const pending: { item: BackgroundItem; sha: string }[] = [];
  let cached = 0;

  const toEntry = (m: BackgroundMetaOut): BackgroundEntry => ({
    file: `backgrounds/frigost/${m.id}.webp`,
    originPx: m.originPx,
    sizePx: m.sizePx,
    bitmapPx: m.bitmapPx,
  });

  for (const f of files) {
    const id = path.basename(f.path, ".swf");
    sources[f.path] = f.sha1;
    const outAbs = path.join(outDir, `${id}.webp`);
    const metaPath = path.join(metaDir, `${id}-${f.sha1}.json`);
    if (fs.existsSync(metaPath) && fs.existsSync(outAbs)) {
      entries[id] = toEntry(
        JSON.parse(fs.readFileSync(metaPath, "utf8")) as BackgroundMetaOut,
      );
      cached++;
      continue;
    }
    pending.push({
      item: { abs: path.join(paths.rc, ...f.path.split("/")), id, outAbs },
      sha: f.sha1,
    });
  }
  const results = await runPool<BackgroundItem, BackgroundResult>(
    pending.map((p) => p.item),
    WORKER,
    opts.jobs,
  );
  results.forEach((r, i) => {
    if (!r.ok) {
      errors.push(`frigost_backgrounds/${r.id}.swf: ${r.error}`);
      return;
    }
    const { ok: _ok, ...meta } = r;
    fs.writeFileSync(
      path.join(metaDir, `${r.id}-${(pending[i] as { sha: string }).sha}.json`),
      stableStringify(meta),
    );
    entries[r.id] = toEntry(meta);
  });

  // WebP de ejecuciones anteriores que ya no tienen SWF (solo con la lista completa)
  if (opts.only === undefined && opts.limit === undefined) {
    const keep = new Set(
      files.map((f) => `${path.basename(f.path, ".swf")}.webp`),
    );
    for (const f of fs.readdirSync(outDir)) {
      if (!keep.has(f)) fs.rmSync(path.join(outDir, f), { force: true });
    }
  }
  pruneOldTags(cacheDir, [tag]);
  writeBackgroundIndexPart(paths, "frigost", entries);
  writeSources(cacheDir, sources);
  reportStage(
    paths,
    "shapes-backgrounds",
    `shapes-backgrounds: ${Object.keys(entries).length} fondos de Frigost (${pending.length} convertidos, ${cached} de caché), ${errors.length} errores, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    [`salida: ${mb(dirBytes(outDir))}`],
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    files: Object.keys(entries).length,
    errors,
  };
}
