import { readFile, stat } from "node:fs/promises";
import { type AssetManifest, readManifest } from "./manifest";

export interface ManifestDiff {
  added: string[];
  changed: string[];
  removed: string[];
  /** Bytes de objetos del manifiesto nuevo cuyo sha1 no está en el antiguo (cada sha1 una vez). */
  bytesToDownload: number;
  /** Cantidad de objetos distintos a descargar. */
  objectsToDownload: number;
}

export type SizeLookup = (sha1: string, path: string) => Promise<number>;

export function diffManifests(
  from: AssetManifest,
  to: AssetManifest,
): Omit<ManifestDiff, "bytesToDownload"> & { download: Map<string, string> } {
  const added: string[] = [];
  const changed: string[] = [];
  const removed: string[] = [];
  const have = new Set(Object.values(from.files));
  const download = new Map<string, string>();
  for (const [path, sha1] of Object.entries(to.files)) {
    const before = from.files[path];
    if (before === undefined) added.push(path);
    else if (before !== sha1) changed.push(path);
    if (!have.has(sha1) && !download.has(sha1)) download.set(sha1, path);
  }
  for (const path of Object.keys(from.files))
    if (!(path in to.files)) removed.push(path);
  added.sort();
  changed.sort();
  removed.sort();
  return {
    added,
    changed,
    removed,
    download,
    objectsToDownload: download.size,
  };
}

/** Tamaños desde `<manifiesto>.sizes.json` si existe; si no, desde `assetsDir` (stat del fichero). */
export async function sizeLookupFor(
  toManifestPath: string,
  assetsDir?: string,
): Promise<SizeLookup> {
  const sizesPath = toManifestPath.replace(/\.json$/, ".sizes.json");
  try {
    const sizes = JSON.parse(await readFile(sizesPath, "utf8")) as Record<
      string,
      number
    >;
    return async (sha1, path) => {
      const size = sizes[sha1];
      if (size === undefined)
        throw new Error(`${path}: sin tamaño para ${sha1} en ${sizesPath}`);
      return size;
    };
  } catch (error) {
    if (!assetsDir) {
      throw new Error(
        `no hay ${sizesPath} ni --assets para medir los ficheros (${(error as Error).message})`,
      );
    }
    return async (_sha1, path) => (await stat(`${assetsDir}/${path}`)).size;
  }
}

export async function diff(opts: {
  from: string;
  to: string;
  assets?: string;
}): Promise<ManifestDiff> {
  const [from, to] = await Promise.all([
    readManifest(opts.from),
    readManifest(opts.to),
  ]);
  const d = diffManifests(from, to);
  const sizeOf = await sizeLookupFor(opts.to, opts.assets);
  let bytes = 0;
  for (const [sha1, path] of d.download) bytes += await sizeOf(sha1, path);
  return {
    added: d.added,
    changed: d.changed,
    removed: d.removed,
    bytesToDownload: bytes,
    objectsToDownload: d.objectsToDownload,
  };
}
