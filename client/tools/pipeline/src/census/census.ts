import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PIPELINE_DIR, PIPELINE_VERSION, type PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir, globToRegExp, toRel, walk } from "../util/fs";
import { sha1File } from "../util/hash";
import { stableStringify } from "../util/json";
import { runPool } from "../util/pool";
import type { CensusItem } from "./census-worker";
import { classifyPath, compileExclusions } from "./rules";
import {
  CATEGORIES,
  type Census,
  type CensusFile,
  type ExclusionRule,
} from "./types";

const WORKER = fileURLToPath(new URL("./census-worker.ts", import.meta.url));

/** se invalida la caché de fichero cuando cambian reglas o clasificadores */
const CENSUS_CACHE_TAG = "c2";

const CALL_CATS = new Set(["sprite", "rider", "spell", "object"]);

const G_FAMILY = /^clips\/gfx\/(g1|g2|g2_frigost1y2|g3_frigost3)\.swf$/;
const O_FAMILY = /^clips\/gfx\/o(1[0-2]|[1-9])\.swf$/;

const CACHE_KEY = `${PIPELINE_VERSION}-${CENSUS_CACHE_TAG}`;

const basename = (p: string): string => p.split("/").pop() ?? p;

export interface CensusOpts {
  jobs: number;
  only?: string | undefined;
}

interface CacheEntry {
  v: string;
  file: CensusFile;
  dupHashes?: Record<string, string>;
}

interface MissResult {
  file: CensusFile;
  dupHashes?: Record<string, string>;
}

/**
 * Etapa census: recorre todos los SWF de RC, clasifica por reglas de ruta y
 * contenido, aplica exclusiones y escribe BUILD/census.json.
 */
export async function runCensus(
  paths: PipelinePaths,
  opts: CensusOpts,
): Promise<{ census: Census; stats: { parseMs: number; cacheHits: number } }> {
  const allRel = [...walk(paths.rc)].map((a) => toRel(a, paths.rc)).sort();
  let swfRel = allRel.filter((f) => f.endsWith(".swf"));
  if (opts.only) {
    const re = globToRegExp(opts.only);
    swfRel = swfRel.filter((f) => re.test(f));
  }

  const nonSwf: { path: string; note: string }[] = [];
  for (const f of allRel) {
    if (/^clips\/gfx\/frigost_backgrounds\/[^/]+\.png$/.test(f)) {
      nonSwf.push({ path: f, note: "no los carga el cliente Flash" });
    } else if (f.startsWith("demonis/") && !f.endsWith(".swf")) {
      nonSwf.push({ path: f, note: "no es SWF" });
    }
  }

  const exclusionsRaw = JSON.parse(
    fs.readFileSync(
      path.join(PIPELINE_DIR, "census", "exclusions.json"),
      "utf8",
    ),
  ) as ExclusionRule[];
  const exclusions = compileExclusions(exclusionsRaw);

  // cadena de accesorios: ficheros que accessories.swf importa
  const accAbs = path.join(
    paths.rc,
    "clips",
    "sprites",
    "accessories",
    "accessories.swf",
  );
  const chainSet = new Set<string>();
  if (fs.existsSync(accAbs)) {
    const accSw = parseSwf(fs.readFileSync(accAbs), { wantActions: false });
    for (const im of accSw.imports) chainSet.add(basename(im.url));
    chainSet.add("accessories.swf");
  }

  // orden de importación e ids sueltos de clips/objects.swf
  const importOrder: string[] = [];
  const suelto = new Map<string, string>();
  const objAbs = path.join(paths.rc, "clips", "objects.swf");
  if (fs.existsSync(objAbs)) {
    const objSw = parseSwf(fs.readFileSync(objAbs), { wantActions: false });
    for (const im of objSw.imports) {
      const b = basename(im.url);
      if (!importOrder.includes(b)) importOrder.push(b);
      suelto.set(im.name, b);
    }
  }

  const cacheDir = path.join(paths.cache, "census");
  ensureDir(cacheDir);

  const items: CensusItem[] = [];
  const results = new Map<string, MissResult>();
  const sources: Record<string, string> = {};
  let cacheHits = 0;

  for (const rel of swfRel) {
    const abs = path.join(paths.rc, ...rel.split("/"));
    const sha = await sha1File(abs);
    sources[rel] = sha;
    let hit = false;
    try {
      const ce = JSON.parse(
        fs.readFileSync(path.join(cacheDir, `${sha}.json`), "utf8"),
      ) as CacheEntry;
      if (ce.v === CACHE_KEY && ce.file.path === rel) {
        const mr: MissResult = { file: ce.file };
        if (ce.dupHashes) mr.dupHashes = ce.dupHashes;
        results.set(rel, mr);
        cacheHits++;
        hit = true;
      }
    } catch {
      // sin caché o corrupta: se recalcula
    }
    if (hit) continue;
    const rule = classifyPath(rel);
    const cat = rule?.category ?? "other";
    const sym: CensusItem["symbolsFamily"] = G_FAMILY.test(rel)
      ? "g"
      : O_FAMILY.test(rel)
        ? "o"
        : null;
    const needCalls = CALL_CATS.has(cat);
    const needSprite =
      cat === "sprite" ||
      cat === "rider" ||
      /^clips\/sprites\/[^/]+\.swf$/.test(rel);
    const needSpell = cat === "spell";
    items.push({
      abs,
      rel,
      sha1: sha,
      bytes: fs.statSync(abs).size,
      category: cat,
      sub: rule?.sub ?? "",
      wantActions: needCalls || needSprite || needSpell || sym !== null,
      symbolsFamily: sym,
      needCalls,
      needSprite,
      needSpell,
    });
  }

  const t0 = Date.now();
  let parseMs = 0;
  if (items.length > 0) {
    const outs = await runPool<CensusItem, MissResult>(
      items,
      WORKER,
      opts.jobs,
    );
    parseMs = Date.now() - t0;
    for (const r of outs) results.set(r.file.path, r);
    // persistir caché de los recalculados
    for (const r of outs) {
      const entry: CacheEntry = { v: CACHE_KEY, file: r.file };
      if (r.dupHashes) entry.dupHashes = r.dupHashes;
      fs.writeFileSync(
        path.join(cacheDir, `${r.file.sha1}.json`),
        stableStringify(entry),
      );
    }
  } else {
    parseMs = 0;
  }

  // post-paso determinista
  const files: CensusFile[] = [];
  const oOwners = new Map<string, { file: string; sha1: string }[]>();
  for (const rel of swfRel) {
    const r = results.get(rel);
    if (!r) continue;
    const file = r.file;
    // categoría y sub siempre se recalculan de la ruta (la caché puede ser vieja)
    const rule = classifyPath(rel);
    file.category = rule?.category ?? "other";
    file.sub = rule?.sub ?? "";
    if (!rule && !file.error) {
      file.error = "sin regla de categoría";
    }
    if (file.category === "accessory") {
      const isChain = chainSet.has(basename(rel));
      file.sub = isChain ? "chain" : "outOfChain";
      if (!isChain && !file.flags.includes("outOfChain"))
        file.flags.push("outOfChain");
    }
    for (const ex of exclusions) {
      if (!ex.re.test(rel)) continue;
      if (ex.when === "noExports" && file.exports !== 0) continue;
      file.excluded = { reason: ex.reason, sprint: ex.sprint };
      break;
    }
    if (O_FAMILY.test(rel) && file.symbols && r.dupHashes) {
      for (const [id, tagSha] of Object.entries(r.dupHashes)) {
        const l = oOwners.get(id) ?? [];
        l.push({ file: basename(rel), sha1: tagSha });
        oOwners.set(id, l);
      }
    }
    files.push(file);
  }

  const duplicates: Census["duplicates"] = [];
  for (const [id, l] of [...oOwners.entries()].sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  )) {
    if (l.length < 2) continue;
    const same = l.every((x) => x.sha1 === l[0]?.sha1);
    const sueltoFile = suelto.get(id);
    let chosen: string;
    if (sueltoFile && l.some((x) => x.file === sueltoFile)) {
      chosen = sueltoFile;
    } else {
      chosen =
        [...l].sort(
          (a, b) =>
            (importOrder.indexOf(a.file) === -1
              ? importOrder.length
              : importOrder.indexOf(a.file)) -
            (importOrder.indexOf(b.file) === -1
              ? importOrder.length
              : importOrder.indexOf(b.file)),
        )[0]?.file ??
        l[0]?.file ??
        "";
    }
    duplicates.push({
      family: "o",
      id,
      files: l.map((x) => x.file),
      sha1: l.map((x) => x.sha1),
      sameContent: same,
      chosen,
    });
    for (const f of files) {
      if (f.category === "object" && f.symbols?.[id]) {
        if (!f.flags.includes("duplicate")) f.flags.push("duplicate");
      }
    }
  }

  const totals = Object.fromEntries(
    CATEGORIES.map((c) => [c, 0]),
  ) as Census["totals"];
  for (const f of files) {
    totals[f.category] = (totals[f.category] ?? 0) + 1;
  }

  const census: Census = {
    pipelineVersion: PIPELINE_VERSION,
    totals,
    files,
    duplicates,
    nonSwf,
  };

  const stats = { parseMs, cacheHits };
  return { census, stats };
}

export interface CensusOutput {
  code: number;
  files: number;
  noCategory: number;
  errors: number;
  excluded: number;
  parseMs: number;
  cacheHits: number;
  census: Census;
}

export async function stageCensus(
  paths: PipelinePaths,
  opts: CensusOpts,
): Promise<CensusOutput> {
  const { census, stats } = await runCensus(paths, opts);

  ensureDir(paths.build);
  fs.writeFileSync(
    path.join(paths.build, "census.json"),
    stableStringify(census),
  );

  let noCategory = 0;
  let errors = 0;
  let excluded = 0;
  for (const f of census.files) {
    if (!classifyPath(f.path)) noCategory++;
    if (f.error) errors++;
    if (f.excluded) excluded++;
  }

  // resumen de texto
  const lines: string[] = [];
  lines.push(`ficheros: ${census.files.length}`);
  lines.push(`sin categoría: ${noCategory}`, `errores: ${errors}`);
  lines.push(`excluidos: ${excluded}`);
  lines.push("", "categorías:");
  for (const [cat, n] of Object.entries(census.totals).sort()) {
    lines.push(`  ${cat} ${n}`);
  }
  const symCount = new Map<string, number>();
  for (const f of census.files) {
    if (f.symbols) {
      for (const s of Object.values(f.symbols)) {
        symCount.set(s.cls, (symCount.get(s.cls) ?? 0) + 1);
      }
    }
  }
  lines.push("", "clases de símbolo (g+o):");
  for (const [k, v] of [...symCount.entries()].sort()) {
    lines.push(`  ${k} ${v}`);
  }
  const spellCount = new Map<string, number>();
  const patterns = new Set<string>();
  const styles = new Map<string, number>();
  let usesColor = 0;
  let usesAccessory = 0;
  let mountLayers = 0;
  const flagFiles = new Map<string, string[]>();
  for (const f of census.files) {
    if (f.spell) {
      spellCount.set(f.spell.cls, (spellCount.get(f.spell.cls) ?? 0) + 1);
      if (f.spell.pattern) patterns.add(f.spell.pattern);
    }
    if (f.sprite) {
      styles.set(
        f.sprite.exportStyle,
        (styles.get(f.sprite.exportStyle) ?? 0) + 1,
      );
      if (f.sprite.usesColor) usesColor++;
      if (f.sprite.usesAccessory) usesAccessory++;
      if (f.sprite.hasMountLayers) mountLayers++;
    }
    for (const fl of f.flags) {
      const l = flagFiles.get(fl) ?? [];
      l.push(f.path);
      flagFiles.set(fl, l);
    }
  }
  lines.push("", "clases de hechizo:");
  for (const [k, v] of [...spellCount.entries()].sort()) {
    lines.push(`  ${k} ${v}`);
  }
  lines.push(`  patrones procedurales: ${patterns.size}`);
  lines.push("", "estilos de export (sprite+rider):");
  for (const [k, v] of [...styles.entries()].sort()) {
    lines.push(`  ${k} ${v}`);
  }
  lines.push(
    `usesColor ${usesColor} usesAccessory ${usesAccessory} hasMountLayers ${mountLayers}`,
  );
  lines.push("", "flags:");
  for (const [fl, l] of [...flagFiles.entries()].sort()) {
    lines.push(`  ${fl} (${l.length}): ${l.join(", ")}`);
  }
  lines.push("", `parseMs: ${stats.parseMs}`, `cacheHits: ${stats.cacheHits}`);
  fs.writeFileSync(
    path.join(paths.build, "census-summary.txt"),
    `${lines.join("\n")}\n`,
  );

  // sources para publish
  const sourcesOut = path.join(paths.cache, "census", "sources.json");
  ensureDir(path.dirname(sourcesOut));
  const sources: Record<string, string> = {};
  for (const f of census.files) sources[f.path] = f.sha1;
  fs.writeFileSync(sourcesOut, stableStringify(sources));

  console.log(
    `census: ${census.files.length} ficheros, ${noCategory} sin categoría, ` +
      `${errors} errores, ${excluded} excluidos`,
  );
  console.log(
    `census: parse ${stats.parseMs} ms, cache ${stats.cacheHits}/${census.files.length}`,
  );
  return {
    code: 0,
    files: census.files.length,
    noCategory,
    errors,
    excluded,
    parseMs: stats.parseMs,
    cacheHits: stats.cacheHits,
    census,
  };
}
