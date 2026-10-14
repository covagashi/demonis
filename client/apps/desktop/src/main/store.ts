/**
 * `store` de C2: JSON en `userData/store.json`, solo claves de la lista blanca. Escritura
 * atómica y serializada. Si el fichero existe pero no es JSON válido, `get` devuelve
 * `undefined` para todo, `set` rechaza `corrupt` y el fichero no se toca (así se puede
 * recuperar a mano).
 */

import {
  isStoreKey,
  MAX_STORE_VALUE_BYTES,
  type StoreErrorCode,
} from "../shared/ipc";
import type { FsLike } from "./fsLike";
import { createJsonFile, type JsonObject } from "./jsonFile";

/** Rechazo de `store`; `message === code`. */
export class StoreError extends Error {
  readonly code: StoreErrorCode;
  constructor(code: StoreErrorCode) {
    super(code);
    this.name = "StoreError";
    this.code = code;
  }
}

export interface Store {
  /** `undefined` si no existe. Rechaza `invalidKey` si la clave no está en la lista blanca. */
  get(key: unknown): Promise<unknown>;
  set(key: unknown, value: unknown): Promise<void>;
}

export const STORE_FILE = "store.json";

export function createStore(opts: { dir: string; fs: FsLike }): Store {
  const file = createJsonFile({ dir: opts.dir, name: STORE_FILE, fs: opts.fs });
  // Estado en memoria tras la primera lectura; solo cambia cuando la escritura acaba.
  let current: JsonObject | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  async function snapshot(): Promise<{ data: JsonObject; corrupt: boolean }> {
    const loaded = await file.load();
    current ??= loaded.data;
    return { data: current, corrupt: loaded.corrupt };
  }

  return {
    async get(key) {
      if (!isStoreKey(key)) throw new StoreError("invalidKey");
      await tail.catch(() => {});
      const { data, corrupt } = await snapshot();
      if (corrupt) return undefined;
      return data[key];
    },
    set(key, value) {
      const run = tail
        .catch(() => {})
        .then(async () => {
          if (!isStoreKey(key)) throw new StoreError("invalidKey");
          let json: string | undefined;
          try {
            json = JSON.stringify(value);
          } catch {
            throw new StoreError("notSerializable");
          }
          if (json === undefined) throw new StoreError("notSerializable");
          if (Buffer.byteLength(json, "utf8") > MAX_STORE_VALUE_BYTES) {
            throw new StoreError("tooLarge");
          }
          const { data, corrupt } = await snapshot();
          if (corrupt) throw new StoreError("corrupt");
          const next: JsonObject = {
            ...data,
            [key]: JSON.parse(json) as unknown,
          };
          try {
            await file.write(next);
          } catch (err) {
            console.error(
              "store: write failed",
              err instanceof Error ? err.name : typeof err,
            );
            throw new StoreError("corrupt");
          }
          current = next;
        });
      tail = run;
      return run;
    },
  };
}
