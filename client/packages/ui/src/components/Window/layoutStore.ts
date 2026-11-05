/** Posición guardada de cada ventana, por `id`, en unidades lógicas. */
export type WindowLayout = Readonly<Record<string, { x: number; y: number }>>;

/** Subconjunto de `window.dc.store` (C2) que usa el gestor de ventanas. */
export interface KeyValueStore {
  get<T>(key: "ui.layout"): Promise<T | undefined>;
  set<T>(key: "ui.layout", value: T): Promise<void>;
}

export const LAYOUT_KEY = "ui.layout";

/** Almacén en memoria para cuando no hay puente (Ladle, tests). */
export function memoryStore(): KeyValueStore {
  const data = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => data.get(key) as T | undefined,
    set: async <T>(key: string, value: T) => {
      data.set(key, value);
    },
  };
}

/** `window.dc.store` si existe el puente del renderer; si no, memoria. */
export function defaultStore(): KeyValueStore {
  const bridge = (globalThis as { dc?: { store?: KeyValueStore } }).dc;
  return bridge?.store ?? memoryStore();
}
