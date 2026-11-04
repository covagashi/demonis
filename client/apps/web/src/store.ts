/**
 * `store` de C2 en el navegador (sprint 36, T2): `localStorage`, que basta para lo que guarda el
 * cliente (ajustes, Héroes, disposición de la UI y logros fijados; menos de 1 MiB por clave). Las
 * mismas reglas que el `main` de Electron (docs/ipc.md, «`store`, `secrets` y `window`»): solo
 * las claves de `STORE_KEYS`, como mucho `MAX_STORE_VALUE_BYTES` de JSON en UTF-8, y los fallos
 * rechazan con `Error(código)`.
 *
 * Sin `localStorage` (navegación privada estricta, cookies bloqueadas) se guarda en memoria: la
 * partida funciona y los ajustes duran lo que dure la pestaña.
 */

import type { DcBridge, StoreKey } from "../../desktop/src/preload/api";
import {
  isStoreKey,
  MAX_STORE_VALUE_BYTES,
} from "../../desktop/src/shared/ipc";

/** Lo que se usa de `Storage`. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Prefijo de las claves: el origen puede compartirse con otras páginas del dominio. */
export const STORE_PREFIX = "pippop:";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

/** `window.localStorage` si se puede usar; si no, memoria. */
export function browserStorage(): StorageLike {
  try {
    const s = globalThis.localStorage;
    const probe = `${STORE_PREFIX}probe`;
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return memoryStorage();
  }
}

export function createWebStore(storage: StorageLike): DcBridge["store"] {
  return {
    async get<T>(key: StoreKey): Promise<T | undefined> {
      if (!isStoreKey(key)) throw new Error("invalidKey");
      let raw: string | null;
      try {
        raw = storage.getItem(STORE_PREFIX + key);
      } catch {
        throw new Error("corrupt");
      }
      if (raw === null) return undefined;
      try {
        return JSON.parse(raw) as T;
      } catch {
        throw new Error("corrupt");
      }
    },
    async set<T>(key: StoreKey, value: T): Promise<void> {
      if (!isStoreKey(key)) throw new Error("invalidKey");
      let raw: string | undefined;
      try {
        raw = JSON.stringify(value);
      } catch {
        throw new Error("notSerializable");
      }
      if (raw === undefined) throw new Error("notSerializable");
      if (new TextEncoder().encode(raw).length > MAX_STORE_VALUE_BYTES) {
        throw new Error("tooLarge");
      }
      try {
        storage.setItem(STORE_PREFIX + key, raw);
      } catch {
        // Cuota llena: como un fallo de escritura en disco en Electron.
        throw new Error("corrupt");
      }
    },
  };
}
