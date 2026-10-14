import fs from "node:fs";
import path from "node:path";

import { PIPELINE_VERSION, type PipelinePaths } from "../config";
import { ensureDir, toRel, walk } from "../util/fs";
import { sha1, sha1File } from "../util/hash";
import { stableStringify } from "../util/json";

export interface Manifest {
  version: string;
  pipelineVersion: string;
  sources: Record<string, string>;
  files: Record<string, string>;
  scales: number[];
}

/**
 * Etapa publish: escribe OUT/manifest.json (C6). `files` = todo OUT salvo
 * manifest.json y _build/; `sources` = unión de .pipeline-cache/<etapa>/sources.json;
 * `version` = 12 primeros hex del sha1 de stableStringify(files).
 */
export async function stagePublish(paths: PipelinePaths): Promise<Manifest> {
  const files: Record<string, string> = {};
  if (fs.existsSync(paths.out)) {
    for (const abs of walk(paths.out)) {
      const rel = toRel(abs, paths.out);
      if (rel === "manifest.json" || rel.startsWith("_build/")) continue;
      files[rel] = await sha1File(abs);
    }
  }

  const sources: Record<string, string> = {};
  if (fs.existsSync(paths.cache)) {
    const stageDirs = fs
      .readdirSync(paths.cache, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    for (const d of stageDirs) {
      const p = path.join(paths.cache, d, "sources.json");
      if (!fs.existsSync(p)) continue;
      const m = JSON.parse(fs.readFileSync(p, "utf8")) as Record<
        string,
        string
      >;
      for (const [k, v] of Object.entries(m)) sources[k] = v;
    }
  }

  const manifest: Manifest = {
    version: sha1(stableStringify(files)).slice(0, 12),
    pipelineVersion: PIPELINE_VERSION,
    sources,
    files,
    scales: [2],
  };
  ensureDir(paths.out);
  fs.writeFileSync(
    path.join(paths.out, "manifest.json"),
    stableStringify(manifest),
  );
  console.log(
    `publish: ${Object.keys(files).length} ficheros, version ${manifest.version}`,
  );
  return manifest;
}
