import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PipelinePaths } from "../config";
import { ensureDir, globToRegExp } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { StageCache, writeDataSummary, writeSources } from "./common";
import {
  type MapItem,
  type MapMeta,
  type MapResult,
  mapOutName,
  parseMapStem,
} from "./maps-worker";

const WORKER = fileURLToPath(new URL("./maps-worker.ts", import.meta.url));

export interface MapsOpts {
  jobs: number;
  /** glob sobre la ruta relativa a RC (`data/maps/...`) */
  only?: string | undefined;
  /** solo los N primeros nombres en orden alfabético (pruebas) */
  limit?: number | undefined;
}

export interface MapsStageResult {
  code: number;
  files: number;
  errors: string[];
  /** avisos no fatales por fichero */
  warnings: string[];
  keyed: number;
  unkeyed: number;
  encrypted: number;
  clearKeyed: number;
  clearUnkeyed: number;
  idsWithSeveralDates: number;
}

interface CacheEntry extends MapMeta {
  sha1: string;
}

const BARE_ID = /^\d+$/;

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Etapa data-maps: un JSON por SWF de mapa en `OUT/maps/<id>_<fecha>.json` y el
 * índice `OUT/maps/index.json` (`{ "<id>": ["<fecha>", ...] }`).
 */
export async function stageDataMaps(
  paths: PipelinePaths,
  opts: MapsOpts,
): Promise<MapsStageResult> {
  const mapsDir = path.join(paths.rc, "data", "maps");
  let names = fs
    .readdirSync(mapsDir)
    .filter((f) => f.endsWith(".swf"))
    .sort(byName);
  if (opts.only) {
    const re = globToRegExp(opts.only);
    names = names.filter((n) => re.test(`data/maps/${n}`));
  }
  if (opts.limit !== undefined) names = names.slice(0, opts.limit);

  const cacheDir = path.join(paths.cache, "data-maps");
  const cache = new StageCache<CacheEntry>(cacheDir);
  const outDir = path.join(paths.out, "maps");
  ensureDir(outDir);
  const sources: Record<string, string> = {};
  const errors: string[] = [];

  const metas = new Map<string, MapMeta>(); // clave: nombre del JSON de salida
  const owners = new Map<string, string>();
  const pending: { item: MapItem; srcSha1: string; outName: string }[] = [];
  let cached = 0;

  for (const name of names) {
    const rel = `data/maps/${name}`;
    const stem = name.slice(0, -".swf".length);
    // Demonis 1.14.8 trae `<id>.swf` para las 65 salas de Frigost y Sakaï (14000 a 14064):
    // son copias idénticas de `<id>_<fecha>.swf`, que ya se convierte.
    if (BARE_ID.test(stem)) continue;
    const abs = path.join(mapsDir, name);
    try {
      parseMapStem(stem);
    } catch (e) {
      errors.push(`${rel}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const outName = `${mapOutName(stem)}.json`;
    const prev = owners.get(outName);
    if (prev !== undefined) {
      errors.push(`${rel}: la salida ${outName} ya la produce ${prev}`);
      continue;
    }
    owners.set(outName, rel);
    const srcSha1 = await sha1File(abs);
    sources[rel] = srcSha1;
    const outAbs = path.join(outDir, outName);
    const hit = cache.get(rel, srcSha1);
    if (
      hit &&
      fs.existsSync(outAbs) &&
      (await sha1File(outAbs)) === hit.jsonSha1
    ) {
      const { sha1: _s, ...meta } = hit;
      metas.set(outName, meta);
      cached++;
      continue;
    }
    pending.push({ item: { abs, rel, stem, outAbs }, srcSha1, outName });
  }

  const results = await runPool<MapItem, MapResult>(
    pending.map((p) => p.item),
    WORKER,
    opts.jobs,
  );
  pending.forEach((p, i) => {
    const r = results[i] as MapResult;
    if (!r.ok) {
      errors.push(r.error);
      return;
    }
    const { ok: _ok, ...meta } = r;
    metas.set(p.outName, meta);
    cache.set(p.item.rel, { ...meta, sha1: p.srcSha1 });
  });

  // ficheros de salida que ya no corresponden a ningún SWF (solo con la lista completa)
  if (opts.only === undefined && opts.limit === undefined) {
    for (const f of fs.readdirSync(outDir)) {
      if (f !== "index.json" && !metas.has(f) && !owners.has(f)) {
        fs.rmSync(path.join(outDir, f), { force: true });
      }
    }
  }

  // índice id -> fechas ordenadas
  const dates = new Map<number, string[]>();
  let keyed = 0;
  let encrypted = 0;
  let clearKeyed = 0;
  let clearUnkeyed = 0;
  for (const outName of [...metas.keys()].sort(byName)) {
    const m = metas.get(outName) as MapMeta;
    const l = dates.get(m.id) ?? [];
    if (!l.includes(m.date)) l.push(m.date);
    dates.set(m.id, l);
    if (m.keyed) keyed++;
    if (m.encrypted) encrypted++;
    else if (m.keyed) clearKeyed++;
    else clearUnkeyed++;
  }
  const warnings = [...metas.keys()]
    .sort(byName)
    .filter((k) => metas.get(k)?.warning !== undefined)
    .map(
      (k) =>
        `data/maps/${k.slice(0, -".json".length)}.swf: ${metas.get(k)?.warning}`,
    );
  const index: Record<string, string[]> = {};
  for (const id of [...dates.keys()].sort((a, b) => a - b)) {
    index[String(id)] = (dates.get(id) as string[]).sort(byName);
  }
  fs.writeFileSync(path.join(outDir, "index.json"), stableStringify(index));
  const idsWithSeveralDates = Object.values(index).filter(
    (l) => l.length > 1,
  ).length;

  cache.save();
  writeSources(cacheDir, sources);
  const files = metas.size;
  writeDataSummary(paths, "data-maps", [
    "maps:",
    `  ficheros convertidos: ${files}`,
    `  con X: ${keyed}`,
    `  sin X: ${files - keyed}`,
    `  cifrados: ${encrypted}`,
    `  en claro con X: ${clearKeyed}`,
    `  en claro sin X: ${clearUnkeyed}`,
    `  ids: ${dates.size}`,
    `  ids con más de una fecha: ${idsWithSeveralDates}`,
    `  avisos: ${warnings.length}`,
    ...warnings.map((w) => `    ${w}`),
  ]);
  console.log(
    `data-maps: ${files} mapas (${pending.length} convertidos, ${cached} de caché), ${errors.length} errores, ${warnings.length} avisos`,
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    files,
    errors,
    warnings,
    keyed,
    unkeyed: files - keyed,
    encrypted,
    clearKeyed,
    clearUnkeyed,
    idsWithSeveralDates,
  };
}
