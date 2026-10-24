/**
 * Datos de la Enciclopedia (sprint 27, T7). El runtime nunca carga todas las fichas del bestiario:
 * el índice (`bestiary/index.json`), la ficha abierta, y los dos ficheros de objetos
 * (`encyclopedia/items.json` y `encyclopedia/sources.json`) solo cuando se abre una pestaña de
 * objetos. `loadJson` recibe rutas relativas a `assets-out/demonis/`.
 */

import {
  type BestiaryJsonLoader,
  type BestiaryLoader,
  createBestiaryLoader,
} from "@dc/game-core";

export type ItemTab = "equipment" | "consumable" | "resource" | "cosmetic";

export interface EncyclopediaItem {
  id: number;
  tab: ItemTab;
}

/** `{ "<itemId>": [[monsterId, "classic" | "smartloot", rate], ...] }` */
export type EncyclopediaSources = Readonly<
  Record<
    string,
    readonly (readonly [number, "classic" | "smartloot", number])[]
  >
>;

export interface EncyclopediaData {
  loader: BestiaryLoader;
  loadItems(): Promise<EncyclopediaItem[]>;
  loadSources(): Promise<EncyclopediaSources>;
}

function once<T>(load: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | null = null;
  return () => {
    if (cached === null) {
      const p = load();
      // un fallo no se queda en caché: el siguiente intento vuelve a pedir
      p.catch(() => {
        if (cached === p) cached = null;
      });
      cached = p;
    }
    return cached;
  };
}

export function createEncyclopediaData(
  loadJson: BestiaryJsonLoader,
): EncyclopediaData {
  return {
    loader: createBestiaryLoader(loadJson),
    loadItems: once(async () => {
      const raw = (await loadJson("encyclopedia/items.json")) as {
        items?: EncyclopediaItem[];
      };
      if (!Array.isArray(raw?.items)) {
        throw new Error("encyclopedia/items.json: formato inesperado");
      }
      return raw.items;
    }),
    loadSources: once(async () => {
      const raw = await loadJson("encyclopedia/sources.json");
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        throw new Error("encyclopedia/sources.json: formato inesperado");
      }
      return raw as EncyclopediaSources;
    }),
  };
}
