/**
 * Almacén de assets por contenido (sprint 31, T2). Disposición en `dir` (= `userData/assets`):
 *
 *   objects/<aa>/<sha1>        ficheros verificados
 *   objects/<aa>/<sha1>.part   descarga en curso
 *   manifests/<version>.json   manifiestos descargados
 *   current.json               { version, previous }
 *
 * El cambio de versión es atómico: solo se escribe `current.json` (temporal, `fsync`, `rename`)
 * cuando todos los objetos del manifiesto nuevo existen. Sin Electron: el `main` pasa `dir`.
 */

import { randomBytes } from "node:crypto";
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { join } from "node:path";

/** Subconjunto del manifiesto C6 que necesita el almacén. */
export interface AssetManifest {
  version: string;
  files: Readonly<Record<string, string>>;
}

export interface CurrentPointer {
  version: string;
  previous: string | null;
}

/** Superficie de disco del almacén; `nodeAssetFs` es la real y los tests inyectan fallos. */
export interface AssetFs {
  readText(path: string): Promise<string | null>;
  ensureDir(path: string): Promise<void>;
  /** Escribe el fichero y lo sincroniza con el disco antes de cerrarlo. */
  writeDurable(path: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  /** Nombres de la carpeta, o `[]` si no existe. */
  list(path: string): Promise<string[]>;
  /** `mtime` en milisegundos, o `null` si no existe. */
  mtimeMs(path: string): Promise<number | null>;
  remove(path: string): Promise<void>;
}

export const nodeAssetFs: AssetFs = {
  async readText(path) {
    try {
      return await readFile(path, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  },
  async ensureDir(path) {
    await mkdir(path, { recursive: true });
  },
  async writeDurable(path, data) {
    const handle = await open(path, "w");
    try {
      await handle.writeFile(data, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  async rename(from, to) {
    await rename(from, to);
  },
  async exists(path) {
    try {
      await stat(path);
      return true;
    } catch {
      return false;
    }
  },
  async list(path) {
    try {
      return await readdir(path);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw err;
    }
  },
  async mtimeMs(path) {
    try {
      return (await stat(path)).mtimeMs;
    } catch {
      return null;
    }
  },
  async remove(path) {
    await rm(path, { force: true });
  },
};

/** Errores de `rename` que en Windows suele provocar un antivirus o un indexador. */
const RETRY_CODES: ReadonlySet<string> = new Set(["EPERM", "EBUSY", "EACCES"]);
export const RENAME_RETRIES = 3;
export const RENAME_RETRY_MS = 200;
/** Los `.part` más viejos que esto se borran en `gc`. */
export const PART_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const SHA1 = /^[0-9a-f]{40}$/;
const VERSION = /^[0-9A-Za-z._-]{1,64}$/;

export class AssetStoreError extends Error {
  readonly code: "badVersion" | "noManifest" | "missingObjects" | "badSha1";
  readonly missing: readonly string[];
  constructor(
    code: AssetStoreError["code"],
    message: string,
    missing: readonly string[] = [],
  ) {
    super(message);
    this.name = "AssetStoreError";
    this.code = code;
    this.missing = missing;
  }
}

export interface AssetStore {
  readonly dir: string;
  /** Puntero actual, o `null` si no hay versión instalada. */
  current(): Promise<CurrentPointer | null>;
  /** Manifiesto de esa versión, o `null` si no existe o está dañado. */
  manifest(version: string): Promise<AssetManifest | null>;
  has(sha1: string): Promise<boolean>;
  pathFor(sha1: string): string;
  /** Ruta del `.part` de un objeto (la usa la descarga). */
  partPathFor(sha1: string): string;
  /** Pasa a `version` si todos sus objetos existen; si no, rechaza y no toca `current.json`. */
  commit(version: string): Promise<void>;
  /** Borra objetos no referenciados por `version` ni `previous`, y `.part` de más de 7 días. */
  gc(): Promise<{ removedObjects: number; removedParts: number }>;
}

export function createAssetStore(opts: {
  dir: string;
  fs?: AssetFs;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): AssetStore {
  const { dir } = opts;
  const fs = opts.fs ?? nodeAssetFs;
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const currentFile = join(dir, "current.json");
  let pointer: CurrentPointer | null | undefined;

  const pathFor = (sha1: string): string =>
    join(dir, "objects", sha1.slice(0, 2), sha1);
  const manifestPath = (version: string): string =>
    join(dir, "manifests", `${version}.json`);

  async function readPointer(): Promise<CurrentPointer | null> {
    const text = await fs.readText(currentFile);
    if (text === null) return null;
    try {
      const raw = JSON.parse(text) as Partial<CurrentPointer>;
      if (typeof raw.version !== "string" || !VERSION.test(raw.version)) {
        return null;
      }
      const previous =
        typeof raw.previous === "string" && VERSION.test(raw.previous)
          ? raw.previous
          : null;
      return { version: raw.version, previous };
    } catch {
      return null;
    }
  }

  async function manifest(version: string): Promise<AssetManifest | null> {
    if (!VERSION.test(version)) return null;
    const text = await fs.readText(manifestPath(version));
    if (text === null) return null;
    try {
      const raw = JSON.parse(text) as { version?: unknown; files?: unknown };
      if (
        typeof raw.version !== "string" ||
        typeof raw.files !== "object" ||
        raw.files === null
      ) {
        return null;
      }
      return {
        version: raw.version,
        files: raw.files as Record<string, string>,
      };
    } catch {
      return null;
    }
  }

  async function renameWithRetry(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.rename(from, to);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code ?? "";
        if (!RETRY_CODES.has(code) || attempt >= RENAME_RETRIES - 1) throw err;
        await sleep(RENAME_RETRY_MS);
      }
    }
  }

  return {
    dir,
    async current() {
      if (pointer === undefined) pointer = await readPointer();
      return pointer;
    },
    manifest,
    async has(sha1) {
      return SHA1.test(sha1) && (await fs.exists(pathFor(sha1)));
    },
    pathFor,
    partPathFor: (sha1) => `${pathFor(sha1)}.part`,
    async commit(version) {
      if (!VERSION.test(version)) {
        throw new AssetStoreError(
          "badVersion",
          `versión no válida: ${version}`,
        );
      }
      const m = await manifest(version);
      if (m === null) {
        throw new AssetStoreError(
          "noManifest",
          `falta el manifiesto ${version}`,
        );
      }
      const missing: string[] = [];
      for (const sha1 of new Set(Object.values(m.files))) {
        if (!SHA1.test(sha1)) {
          throw new AssetStoreError("badSha1", `sha1 no válido: ${sha1}`);
        }
        if (!(await fs.exists(pathFor(sha1)))) missing.push(sha1);
      }
      if (missing.length > 0) {
        throw new AssetStoreError(
          "missingObjects",
          `faltan ${missing.length} objetos`,
          missing,
        );
      }
      const before = await this.current();
      if (before?.version === version) return;
      const next: CurrentPointer = {
        version,
        previous: before?.version ?? null,
      };
      await fs.ensureDir(dir);
      const tmp = join(
        dir,
        `current.json.${randomBytes(4).toString("hex")}.tmp`,
      );
      try {
        await fs.writeDurable(tmp, `${JSON.stringify(next)}\n`);
        await renameWithRetry(tmp, currentFile);
      } catch (err) {
        await fs.remove(tmp).catch(() => {});
        throw err;
      }
      pointer = next;
    },
    async gc() {
      const cur = await this.current();
      if (cur === null) return { removedObjects: 0, removedParts: 0 };
      const keepVersions = [cur.version];
      if (cur.previous !== null) keepVersions.push(cur.previous);
      const keep = new Set<string>();
      for (const version of keepVersions) {
        const m = await manifest(version);
        // Un manifiesto ilegible no se puede podar sin riesgo: no se borra nada.
        if (m === null) return { removedObjects: 0, removedParts: 0 };
        for (const sha1 of Object.values(m.files)) keep.add(sha1);
      }
      let removedObjects = 0;
      let removedParts = 0;
      const objectsDir = join(dir, "objects");
      for (const bucket of await fs.list(objectsDir)) {
        for (const name of await fs.list(join(objectsDir, bucket))) {
          const file = join(objectsDir, bucket, name);
          if (name.endsWith(".part")) {
            const mtime = await fs.mtimeMs(file);
            if (mtime !== null && now() - mtime > PART_MAX_AGE_MS) {
              await fs.remove(file);
              removedParts++;
            }
          } else if (!keep.has(name)) {
            await fs.remove(file);
            removedObjects++;
          }
        }
      }
      for (const name of await fs.list(join(dir, "manifests"))) {
        const version = name.endsWith(".sizes.json")
          ? name.slice(0, -11)
          : name.endsWith(".json")
            ? name.slice(0, -5)
            : name;
        if (!keepVersions.includes(version)) {
          await fs.remove(join(dir, "manifests", name));
        }
      }
      return { removedObjects, removedParts };
    },
  };
}
