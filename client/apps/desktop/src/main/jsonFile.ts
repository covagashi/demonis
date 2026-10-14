/**
 * Fichero JSON `{ clave: valor }` con escritura atómica (`<fichero>.tmp` + `rename`) y
 * serializada con una cadena de promesas. Lo comparten `store.json` y `secrets.json`.
 */

import { type FsLike, joinPath } from "./fsLike";

export type JsonObject = Record<string, unknown>;

export interface LoadedJson {
  data: JsonObject;
  /** `true` si el fichero existe pero no es un objeto JSON válido (no se toca). */
  corrupt: boolean;
}

export interface JsonFile {
  load(): Promise<LoadedJson>;
  /** Sustituye el contenido completo; serializado y atómico. */
  write(next: JsonObject): Promise<void>;
}

export function createJsonFile(opts: {
  dir: string;
  name: string;
  fs: FsLike;
  mode?: number;
}): JsonFile {
  const { fs, mode } = opts;
  const path = joinPath(opts.dir, opts.name);
  const tmp = `${path}.tmp`;
  let loaded: Promise<LoadedJson> | null = null;
  let chain: Promise<unknown> = Promise.resolve();

  async function readOnce(): Promise<LoadedJson> {
    const text = await fs.readText(path);
    if (text === null) return { data: {}, corrupt: false };
    try {
      const value: unknown = JSON.parse(text);
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return { data: {}, corrupt: true };
      }
      return { data: value as JsonObject, corrupt: false };
    } catch {
      return { data: {}, corrupt: true };
    }
  }

  return {
    load() {
      loaded ??= readOnce();
      return loaded;
    },
    write(next) {
      const run = chain.then(async () => {
        await fs.ensureDir(opts.dir);
        await fs.writeText(tmp, JSON.stringify(next), mode);
        await fs.rename(tmp, path);
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}
