/**
 * Decorado propio de los mapas modernos de Demonis (sprint 29, T13; ampliación de C6). Lee lo que
 * publica la etapa `demonis-modern-terrain` del pipeline:
 *
 * - `demonis/modern-terrain/index.json`: `{ schema: 1, maps: { "<id>": {...} } }`.
 * - `demonis/modern-terrain/<id>/map.json`: `graphics` (`[suelo, objeto]` de las 595 celdas, la
 *   condición `admit` del loader), `floors`, `suns` y `foreground` (objeto de la biblioteca del
 *   mapa con el primer plano, o `null`).
 * - `demonis/modern-terrain/<id>/tiles/...` y `backgrounds/index.json`: una biblioteca de tiles
 *   con el formato de `tiles/` que se abre con `createTileLibrary`.
 *
 * `decorFor(map)` devuelve el decorado solo si el loader admite el mapa (`admitModernDecor`); si
 * no, `null` y el mapa se dibuja con la biblioteca global. Semántica en
 * `packages/world/README.md` §18.
 */

import {
  admitModernDecor,
  type ModernDecorMapShape,
  modernDecorGroundLevel,
} from "@dc/game-core/rules";

import { createTileLibrary } from "./tiles";
import type { TileLibrary, TileLibraryOptions, TileLoader } from "./tileTypes";

/** Carpeta de la etapa dentro de `assets-out`. */
export const MODERN_DECOR_DIR = "demonis/modern-terrain/";
/** Objeto de la biblioteca de un mapa moderno que guarda su primer plano (`foreground.swf`). */
export const MODERN_FOREGROUND_OBJECT = 0;
/** Objeto de la biblioteca global que el loader pone en cada celda de `suns` (`attachMovie("1030")`). */
export const MODERN_SUN_OBJECT = 1030;
/** Mapas cuya biblioteca se conserva (solo datos: las páginas se sueltan con su dueño). */
const MODERN_DECOR_LIBRARIES = 4;

export interface ModernDecor {
  mapId: number;
  /** Suelos y objetos del mapa: sustituye a la biblioteca global en este mapa. */
  tiles: TileLibrary;
  /** Objeto de `tiles` con el primer plano, o `null` si el banco no lo trae. */
  foregroundObject: number | null;
  /** Celdas con sol (`demonisModernSun`, objeto `MODERN_SUN_OBJECT` de la biblioteca global). */
  suns: readonly number[];
  /** `groundLevel` que sustituye al de la celda (`7 + floor * 27 / 860`). */
  groundLevels: ReadonlyMap<number, number>;
}

/** Lo que consume `@dc/world` (`WorldViewOptions.modernDecor`). */
export interface ModernDecorSource {
  /** Decorado del mapa si el loader lo admite; `null` si no (o si falla la lectura, con aviso). */
  decorFor(
    map: ModernDecorMapShape & { mapId: number },
  ): Promise<ModernDecor | null>;
}

export interface ModernDecorOptions {
  /** Cargador de las bibliotecas de cada mapa (tests sin WebGL). */
  loader?: TileLoader;
  /** Lectura de los JSON propios (`index.json`, `map.json`); por defecto `loader.json` o `fetch`. */
  json?: (url: string) => Promise<unknown>;
  warn?: (message: string) => void;
  /** Crea la biblioteca de un mapa (tests); por defecto `createTileLibrary` sin caché. */
  createLibrary?: (baseUrl: string, options: TileLibraryOptions) => TileLibrary;
}

interface RawIndex {
  schema?: number;
  maps?: Record<string, unknown>;
}

interface RawMap {
  schema?: number;
  mapId?: number;
  graphics?: [number, number][];
  floors?: Record<string, number>;
  suns?: number[];
  foreground?: number | null;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} al pedir ${url}`);
  return response.json() as Promise<unknown>;
}

const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** `baseUrl` es el de `assets-out` (`"dca://assets/"`), terminado en `/`. */
export function createModernDecorSource(
  baseUrl: string,
  options: ModernDecorOptions = {},
): ModernDecorSource {
  const root = `${baseUrl}${MODERN_DECOR_DIR}`;
  const warn = options.warn ?? ((m: string) => console.warn(m));
  const loader = options.loader;
  const json =
    options.json ??
    (loader !== undefined ? (u: string) => loader.json(u) : fetchJson);
  const create = options.createLibrary ?? createTileLibrary;
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string): void => {
    if (warned.has(key)) return;
    warned.add(key);
    warn(message);
  };

  let index: Promise<ReadonlySet<number>> | null = null;
  const readIndex = (): Promise<ReadonlySet<number>> => {
    index ??= json(`${root}index.json`).then(
      (raw) =>
        new Set(
          Object.keys((raw as RawIndex | null)?.maps ?? {})
            .map(Number)
            .filter(Number.isInteger),
        ),
      (error: unknown) => {
        // Sin la etapa publicada todos los mapas van con la biblioteca global.
        const text = errorText(error);
        if (!/\b404\b|ENOENT/.test(text)) {
          warnOnce(
            "index",
            `modern-terrain: no se pudo leer index.json: ${text}`,
          );
        }
        return new Set<number>();
      },
    );
    return index;
  };

  /** Datos ya leídos de cada mapa y sus bibliotecas (las últimas `MODERN_DECOR_LIBRARIES`). */
  const maps = new Map<number, Promise<RawMap | null>>();
  const libraries = new Map<number, TileLibrary>();
  const libraryFor = (mapId: number): TileLibrary => {
    const hit = libraries.get(mapId);
    if (hit !== undefined) {
      libraries.delete(mapId);
      libraries.set(mapId, hit);
      return hit;
    }
    // Sin caché propia: lo que suelta la escena se descarga enseguida (la global ya tiene la suya).
    const lib = create(`${root}${mapId}/`, {
      cacheBudgetBytes: 0,
      warn,
      ...(loader !== undefined ? { loader } : {}),
    });
    libraries.set(mapId, lib);
    while (libraries.size > MODERN_DECOR_LIBRARIES) {
      const first = libraries.keys().next().value as number;
      libraries.delete(first);
    }
    return lib;
  };

  const readMap = (mapId: number): Promise<RawMap | null> => {
    let p = maps.get(mapId);
    if (p === undefined) {
      p = json(`${root}${mapId}/map.json`).then(
        (raw) => raw as RawMap,
        (error: unknown) => {
          warnOnce(
            `map:${mapId}`,
            `modern-terrain: no se pudo leer ${mapId}/map.json: ${errorText(error)}`,
          );
          maps.delete(mapId);
          return null;
        },
      );
      maps.set(mapId, p);
    }
    return p;
  };

  return {
    async decorFor(map) {
      const ids = await readIndex();
      if (!ids.has(map.mapId)) return null;
      const raw = await readMap(map.mapId);
      if (raw === null || !Array.isArray(raw.graphics)) return null;
      if (!admitModernDecor(map, raw.graphics)) return null;
      const tiles = libraryFor(map.mapId);
      try {
        await tiles.ready();
      } catch (error) {
        warnOnce(
          `tiles:${map.mapId}`,
          `modern-terrain: biblioteca del mapa ${map.mapId} ilegible (se usa la global): ${errorText(error)}`,
        );
        libraries.delete(map.mapId);
        return null;
      }
      const groundLevels = new Map<number, number>();
      for (const [cell, floor] of Object.entries(raw.floors ?? {})) {
        const id = Number(cell);
        if (Number.isInteger(id) && typeof floor === "number") {
          groundLevels.set(id, modernDecorGroundLevel(floor));
        }
      }
      return {
        mapId: map.mapId,
        tiles,
        foregroundObject:
          typeof raw.foreground === "number" ? raw.foreground : null,
        suns: (raw.suns ?? []).filter((c) => Number.isInteger(c)),
        groundLevels,
      };
    },
  };
}
