import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";

import { type PipelinePaths, ROOT } from "../config";
import { ensureDir, toRel, walk } from "../util/fs";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";

/**
 * Etapa `web-publish` (sprint 37, T1 y T2): copia `assets-out` a una carpeta que sirve el Caddy del
 * cliente web (`/assets/`), con este formato (`docs/assets-web.md`):
 *
 * - `_o/<aa>/<sha1><ext>`: un objeto por contenido, inmutable (caché de un año). JSON y SVG llevan
 *   al lado `<...>.br` (Brotli 9) si ahorra al menos un 10 %.
 * - `_shards/<sha1>.json`: `{ ruta: objeto }` de un trozo de las rutas, inmutable.
 * - `_index.json` (sin caché): versión del manifiesto y, por carpeta de primer nivel, la lista de
 *   trozos; la ruta va al trozo `fnv1a32(ruta) % n`. Pesa unos pocos KB.
 * - El árbol de rutas de siempre (`maps/1.json`...), enlaces duros a los objetos: lo usa el
 *   navegador sin service worker y no gasta disco.
 *
 * Los objetos se copian con reflink cuando el sistema de ficheros lo admite (btrfs, XFS): sin
 * gastar disco y sin que una reescritura de `assets-out` cambie un objeto ya publicado. Se
 * conservan los objetos del índice anterior (`_index.prev.json`) para las pestañas que aún lo usan.
 */

/** Rutas por trozo, aproximadas: decide cuántos trozos tiene cada carpeta. */
export const SHARD_TARGET = 512;
/** Extensiones que se comprimen con Brotli (las imágenes ya van en WebP y los `.gz` ya lo están). */
const BROTLI_EXT = new Set([".json", ".svg", ".txt"]);
const BROTLI_MIN_SAVING = 0.1;
const CONCURRENCY = 8;

const brotli = promisify(zlib.brotliCompress);

export interface WebIndex {
  v: 1;
  version: string;
  files: number;
  bytes: number;
  shards: Record<string, string[]>;
}

/** FNV-1a de 32 bits sobre las unidades UTF-16 de `s`. La repite el service worker (`apps/web/src/sw/resolve.ts`). */
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Carpeta de primer nivel de `rel` (la clave de `shards`); `""` para un fichero en la raíz. */
export function shardKey(rel: string): string {
  const slash = rel.indexOf("/");
  return slash === -1 ? "" : rel.slice(0, slash);
}

/** Extensión del objeto: la del nombre del fichero desde el último punto (`.json`, `.gz`...). */
export function objectExt(rel: string): string {
  const base = rel.slice(rel.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot).toLowerCase();
}

export function objectName(rel: string, hash: string): string {
  return `${hash}${objectExt(rel)}`;
}

export function objectPath(name: string): string {
  return `_o/${name.slice(0, 2)}/${name}`;
}

/** Trozos de `files` (`ruta -> sha1`): por carpeta, `ceil(n / SHARD_TARGET)` trozos. */
export function buildShards(
  files: Record<string, string>,
): Map<string, Array<Record<string, string>>> {
  const byKey = new Map<string, string[]>();
  for (const rel of Object.keys(files).sort()) {
    const key = shardKey(rel);
    const list = byKey.get(key) ?? [];
    list.push(rel);
    byKey.set(key, list);
  }
  const out = new Map<string, Array<Record<string, string>>>();
  for (const [key, rels] of byKey) {
    const n = Math.max(1, Math.ceil(rels.length / SHARD_TARGET));
    const shards = Array.from(
      { length: n },
      () => ({}) as Record<string, string>,
    );
    for (const rel of rels) {
      const shard = shards[fnv1a32(rel) % n] as Record<string, string>;
      shard[rel] = objectName(rel, files[rel] as string);
    }
    out.set(key, shards);
  }
  return out;
}

export interface WebPublishResult {
  code: number;
  newObjects: number;
  newBytes: number;
  brotliFiles: number;
  /** Tamaño en bytes de los ficheros comprimibles y de sus `.br`. */
  brotliRaw: number;
  brotliOut: number;
  removed: number;
  index: WebIndex | null;
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function writeAtomic(file: string, data: string | Buffer): void {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

async function pool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++] as T);
    }),
  );
}

/** Enlace duro de `target` en `link`, salvo que ya sea el mismo fichero. */
function linkTo(target: string, link: string): void {
  try {
    if (fs.statSync(link).ino === fs.statSync(target).ino) return;
    fs.unlinkSync(link);
  } catch {
    // no existía
  }
  ensureDir(path.dirname(link));
  fs.linkSync(target, link);
}

/** Objetos que nombra un índice (leyendo sus trozos). */
function objectsOf(out: string, index: WebIndex | null): Set<string> {
  const names = new Set<string>();
  if (index === null) return names;
  for (const list of Object.values(index.shards)) {
    for (const hash of list) {
      const shard = readJson<Record<string, string>>(
        path.join(out, "_shards", `${hash}.json`),
      );
      for (const name of Object.values(shard ?? {})) names.add(name);
    }
  }
  return names;
}

export async function stageWebPublish(
  paths: PipelinePaths,
  opts: { webOut?: string; log?: (line: string) => void } = {},
): Promise<WebPublishResult> {
  const log = opts.log ?? ((line: string) => console.log(line));
  const out = path.resolve(
    ROOT,
    opts.webOut ?? process.env.DC_WEB_ASSETS ?? "assets-web",
  );
  const empty: WebPublishResult = {
    code: 1,
    newObjects: 0,
    newBytes: 0,
    brotliFiles: 0,
    brotliRaw: 0,
    brotliOut: 0,
    removed: 0,
    index: null,
  };
  const manifest = readJson<{ version: string; files: Record<string, string> }>(
    path.join(paths.out, "manifest.json"),
  );
  if (manifest === null) {
    console.error(
      "web-publish: falta assets-out/manifest.json (pnpm pipeline publish)",
    );
    return empty;
  }
  const files = manifest.files;
  const rels = Object.keys(files).sort();
  for (const rel of rels) {
    if (rel.startsWith("_") || rel.includes("/_") || rel.includes("..")) {
      console.error(`web-publish: ruta no publicable: ${rel}`);
      return empty;
    }
  }

  // 1. Objetos nuevos, comprobando el sha1 contra el fichero, y sus `.br`.
  const result: WebPublishResult = { ...empty, code: 0 };
  const byName = new Map<string, string>();
  for (const rel of rels) {
    const name = objectName(rel, files[rel] as string);
    if (!byName.has(name)) byName.set(name, rel);
  }
  let bytes = 0;
  const mismatches: string[] = [];
  await pool([...byName], CONCURRENCY, async ([name, rel]) => {
    const src = path.join(paths.out, rel);
    const dest = path.join(out, objectPath(name));
    const size = fs.statSync(src).size;
    bytes += size;
    if (!fs.existsSync(dest)) {
      const data = await fs.promises.readFile(src);
      if (sha1(data) !== files[rel]) {
        mismatches.push(rel);
        return;
      }
      ensureDir(path.dirname(dest));
      const tmp = `${dest}.tmp-${process.pid}`;
      await fs.promises.copyFile(src, tmp, fs.constants.COPYFILE_FICLONE);
      await fs.promises.rename(tmp, dest);
      result.newObjects++;
      result.newBytes += size;
    }
    if (!BROTLI_EXT.has(objectExt(rel))) return;
    const br = `${dest}.br`;
    result.brotliRaw += size;
    if (fs.existsSync(br)) {
      result.brotliFiles++;
      result.brotliOut += fs.statSync(br).size;
      return;
    }
    const raw = await fs.promises.readFile(dest);
    const packed = await brotli(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    });
    if (packed.length > raw.length * (1 - BROTLI_MIN_SAVING)) {
      result.brotliOut += raw.length;
      return;
    }
    writeAtomic(br, packed);
    result.brotliFiles++;
    result.brotliOut += packed.length;
  });
  if (mismatches.length > 0) {
    mismatches.sort();
    console.error(
      `web-publish: ${mismatches.length} fichero(s) no coinciden con manifest.json (pnpm pipeline publish):\n  ${mismatches.slice(0, 10).join("\n  ")}`,
    );
    return { ...result, code: 1 };
  }

  // 2. Trozos e índice.
  const index: WebIndex = {
    v: 1,
    version: manifest.version,
    files: rels.length,
    bytes,
    shards: {},
  };
  for (const [key, shards] of buildShards(files)) {
    index.shards[key] = shards.map((shard) => {
      const text = stableStringify(shard);
      const hash = sha1(text);
      const file = path.join(out, "_shards", `${hash}.json`);
      if (!fs.existsSync(file)) {
        writeAtomic(file, text);
        writeAtomic(
          `${file}.br`,
          zlib.brotliCompressSync(Buffer.from(text), {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
          }),
        );
      }
      return hash;
    });
  }

  // 3. Árbol de rutas (enlaces duros) y lo que ya no está.
  const tree = new Set<string>();
  for (const rel of rels) {
    const obj = path.join(
      out,
      objectPath(objectName(rel, files[rel] as string)),
    );
    linkTo(obj, path.join(out, rel));
    tree.add(rel);
    if (fs.existsSync(`${obj}.br`)) {
      linkTo(`${obj}.br`, path.join(out, `${rel}.br`));
      tree.add(`${rel}.br`);
    }
  }
  if (fs.existsSync(out)) {
    for (const entry of fs.readdirSync(out, { withFileTypes: true })) {
      if (entry.name.startsWith("_")) continue;
      const abs = path.join(out, entry.name);
      const list = entry.isDirectory() ? [...walk(abs)] : [abs];
      for (const file of list) {
        if (tree.has(toRel(file, out))) continue;
        fs.unlinkSync(file);
        result.removed++;
      }
    }
  }

  // 4. Índice nuevo; el anterior queda en `_index.prev.json` y se borra lo que ya no nombra ninguno.
  const indexFile = path.join(out, "_index.json");
  const previous = readJson<WebIndex>(indexFile);
  const text = stableStringify(index);
  if (previous === null || stableStringify(previous) !== text) {
    if (previous !== null) {
      writeAtomic(
        path.join(out, "_index.prev.json"),
        stableStringify(previous),
      );
    }
    writeAtomic(indexFile, text);
  }
  const keepIndex = readJson<WebIndex>(path.join(out, "_index.prev.json"));
  const keep = objectsOf(out, index);
  for (const name of objectsOf(out, keepIndex)) keep.add(name);
  const keepShards = new Set([
    ...Object.values(index.shards).flat(),
    ...Object.values(keepIndex?.shards ?? {}).flat(),
  ]);
  const oDir = path.join(out, "_o");
  if (fs.existsSync(oDir)) {
    for (const file of walk(oDir)) {
      const name = path.basename(file).replace(/\.br$/, "");
      if (keep.has(name)) continue;
      fs.unlinkSync(file);
      result.removed++;
    }
  }
  const sDir = path.join(out, "_shards");
  for (const file of fs.readdirSync(sDir)) {
    if (keepShards.has(file.replace(/\.json(\.br)?$/, ""))) continue;
    fs.unlinkSync(path.join(sDir, file));
    result.removed++;
  }

  const shardCount = Object.values(index.shards).flat().length;
  log(
    `web-publish: ${rels.length} rutas, ${byName.size} objetos (${result.newObjects} nuevos, ${(result.newBytes / 1e6).toFixed(1)} MB), ${shardCount} trozos, índice de ${Buffer.byteLength(text)} bytes`,
  );
  if (result.brotliRaw > 0) {
    log(
      `web-publish: Brotli en ${result.brotliFiles} ficheros: ${(result.brotliRaw / 1e6).toFixed(1)} MB -> ${(result.brotliOut / 1e6).toFixed(1)} MB (${((result.brotliOut / result.brotliRaw) * 100).toFixed(1)} %)`,
    );
  }
  log(
    `web-publish: ${result.removed} ficheros viejos borrados; salida en ${out}`,
  );
  return { ...result, index };
}
