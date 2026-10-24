import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import { StageCache, writeDataSummary, writeSources } from "./common";
import {
  censusTree,
  convertBestiaryIndex,
  convertDrops,
  mergeCensus,
  parseXml,
  type XmlCensus,
} from "./demonis-xml-convert";
import type { MonsterItem, MonsterResult } from "./demonis-xml-worker";

const WORKER = fileURLToPath(
  new URL("./demonis-xml-worker.ts", import.meta.url),
);

export interface DemonisOpts {
  jobs: number;
}

export interface DemonisStageResult {
  code: number;
  bestiary: number;
  monsters: number;
  drops: number;
  errors: string[];
}

interface CacheEntry {
  sha1: string;
  jsonSha1: string;
  bytes: number;
  census: XmlCensus;
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Etapa data-demonis: bestiario y enciclopedia de `RC/demonis` a JSON tipado en
 * `OUT/demonis/...`, y censo de etiquetas en `BUILD/demonis-xml-schema.json`.
 */
export async function stageDataDemonis(
  paths: PipelinePaths,
  opts: DemonisOpts,
): Promise<DemonisStageResult> {
  const base = path.join(paths.rc, "demonis");
  const monstersDir = path.join(base, "bestiary", "monsters");
  const cacheDir = path.join(paths.cache, "data-demonis");
  const cache = new StageCache<CacheEntry>(cacheDir);
  const sources: Record<string, string> = {};
  const errors: string[] = [];
  const census: XmlCensus = {};
  let xmlFiles = 0;

  // el formato final de index.json y fichas lo escribe `demonis-bestiary` (sprint 27, T4) en
  // OUT/demonis/bestiary; estas conversiones tipadas intermedias quedan en BUILD
  const outBestiary = path.join(paths.build, "demonis-xml", "bestiary");
  const outMonsters = path.join(outBestiary, "monsters");
  const outEnc = path.join(paths.out, "demonis", "encyclopedia");
  ensureDir(outMonsters);
  ensureDir(outEnc);

  // índice del bestiario
  const indexRel = "demonis/bestiary/index.xml";
  const indexAbs = path.join(base, "bestiary", "index.xml");
  sources[indexRel] = await sha1File(indexAbs);
  let indexIds: number[] = [];
  try {
    const root = parseXml(fs.readFileSync(indexAbs, "utf8"), indexRel);
    mergeCensus(census, censusTree(root));
    xmlFiles++;
    const list = convertBestiaryIndex(root, indexRel);
    indexIds = list.map((e) => e.id);
    fs.writeFileSync(
      path.join(outBestiary, "index.json"),
      stableStringify(list),
    );
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }

  // drops
  const dropsRel = "demonis/encyclopedia/drops.xml";
  const dropsAbs = path.join(base, "encyclopedia", "drops.xml");
  sources[dropsRel] = await sha1File(dropsAbs);
  let drops = 0;
  try {
    const root = parseXml(fs.readFileSync(dropsAbs, "utf8"), dropsRel);
    mergeCensus(census, censusTree(root));
    xmlFiles++;
    const ids = convertDrops(root, dropsRel);
    drops = ids.length;
    fs.writeFileSync(path.join(outEnc, "drops.json"), stableStringify(ids));
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }

  // fichas de monstruo
  const files = fs
    .readdirSync(monstersDir)
    .filter((f) => f.endsWith(".xml"))
    .sort(byName);
  const pending: { item: MonsterItem; srcSha1: string }[] = [];
  const done = new Map<number, CacheEntry>();
  let cached = 0;
  for (const f of files) {
    const rel = `demonis/bestiary/monsters/${f}`;
    const m = /^(\d+)\.xml$/.exec(f);
    if (!m) {
      errors.push(`${rel}: nombre inesperado`);
      continue;
    }
    const id = Number(m[1]);
    const abs = path.join(monstersDir, f);
    const srcSha1 = await sha1File(abs);
    sources[rel] = srcSha1;
    const outAbs = path.join(outMonsters, `${id}.json`);
    const hit = cache.get(rel, srcSha1);
    if (
      hit &&
      fs.existsSync(outAbs) &&
      (await sha1File(outAbs)) === hit.jsonSha1
    ) {
      done.set(id, hit);
      cached++;
      continue;
    }
    pending.push({ item: { abs, rel, id, outAbs }, srcSha1 });
  }

  const results = await runPool<MonsterItem, MonsterResult>(
    pending.map((p) => p.item),
    WORKER,
    opts.jobs,
  );
  pending.forEach((p, i) => {
    const r = results[i] as MonsterResult;
    if (!r.ok) {
      errors.push(r.error);
      return;
    }
    const entry: CacheEntry = {
      sha1: p.srcSha1,
      jsonSha1: r.jsonSha1,
      bytes: r.bytes,
      census: r.census,
    };
    cache.set(p.item.rel, entry);
    done.set(p.item.id, entry);
  });
  // el censo se suma en orden de id para que no dependa del reparto entre workers
  for (const id of [...done.keys()].sort((a, b) => a - b)) {
    mergeCensus(census, (done.get(id) as CacheEntry).census);
    xmlFiles++;
  }

  // ficheros sobrantes de ejecuciones anteriores
  const expected = new Set([...done.keys()].map((id) => `${id}.json`));
  for (const f of fs.readdirSync(outMonsters)) {
    if (!expected.has(f)) fs.rmSync(path.join(outMonsters, f), { force: true });
  }

  // todo monstruo del índice tiene ficha y viceversa
  const have = new Set(done.keys());
  for (const id of indexIds) {
    if (!have.has(id))
      errors.push(`${indexRel}: el monstruo ${id} no tiene ficha`);
  }
  const inIndex = new Set(indexIds);
  for (const id of have) {
    if (!inIndex.has(id)) {
      errors.push(`demonis/bestiary/monsters/${id}.xml: no está en el índice`);
    }
  }

  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "demonis-xml-schema.json"),
    stableStringify({ files: xmlFiles, tags: census }),
  );
  cache.save();
  writeSources(cacheDir, sources);
  writeDataSummary(paths, "data-demonis", [
    "demonis:",
    `  bestiario: ${indexIds.length} monstruos en el índice, ${done.size} fichas`,
    `  drops de la enciclopedia: ${drops}`,
    `  ficheros XML censados: ${xmlFiles}`,
  ]);
  console.log(
    `data-demonis: bestiary=${indexIds.length}, monsters=${done.size}, drops=${drops} (${pending.length} convertidos, ${cached} de caché), ${errors.length} errores`,
  );
  for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
  return {
    code: errors.length > 0 ? 1 : 0,
    bestiary: indexIds.length,
    monsters: done.size,
    drops,
    errors,
  };
}
