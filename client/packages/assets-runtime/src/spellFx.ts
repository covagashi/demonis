/**
 * Biblioteca de efectos de hechizo (sprint 18, T3; ampliación de C6). Firma congelada por T1.
 *
 * Lee `spells/<gfx>/meta.json`, sus atlas (`atlas-<n>.json` y la imagen que nombra su
 * `meta.image`) y, si el meta lo declara, `program.json`. Caché por `gfx`: las peticiones
 * concurrentes comparten la promesa y un fallo (404, JSON inservible, atlas que no carga) se
 * recuerda como `null` toda la sesión. Nunca rechaza. Sin liberación de memoria de vídeo: son unos
 * pocos efectos por pelea.
 */

import type { Texture } from "pixi.js";
import { adaptSpellFxMeta } from "./adapters/sprint09";
import { createDefaultSpriteLoader } from "./defaultSpriteLoader";
import type { SpellFxLibrary, SpellFxMeta, TextureRef } from "./spellFxTypes";
import type { SpriteLoader } from "./spriteTypes";

export interface SpellFxLibraryOptions {
  /** Cargador de ficheros y atlas; por defecto el de producción de los sprites. */
  loader?: SpriteLoader;
  /** Avisos, una vez por efecto; por defecto `console.warn`. */
  warn?: (message: string) => void;
  /**
   * Mipmaps en los atlas de efectos (piezas de hasta escala 0,07 en `511` se ven punteadas sin
   * ellos); por defecto `true`.
   */
  mipmaps?: boolean;
}

function directoryOf(url: string): string {
  return url.slice(0, url.lastIndexOf("/") + 1);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `baseUrl` termina en `/` (`"dca://assets/"`). */
export function createSpellFxLibrary(
  baseUrl: string,
  options?: SpellFxLibraryOptions,
): SpellFxLibrary {
  const loader = options?.loader ?? createDefaultSpriteLoader();
  const warn = options?.warn ?? ((message: string) => console.warn(message));
  const mipmaps = options?.mipmaps ?? true;

  const cache = new Map<string, Promise<SpellFxMeta | null>>();
  const textures = new Map<string, Readonly<Record<string, Texture>>>();

  async function read(gfx: string): Promise<SpellFxMeta | null> {
    const folder = `${baseUrl}spells/${encodeURIComponent(gfx)}/`;
    try {
      const rawMeta = await loader.json(`${folder}meta.json`);
      if (rawMeta === null || rawMeta === undefined) return null;
      const programFile = (rawMeta as { program?: unknown }).program;
      const rawProgram =
        typeof programFile === "string"
          ? await loader.json(folder + programFile)
          : null;
      if (typeof programFile === "string" && rawProgram === null) {
        throw new Error(`falta ${programFile}`);
      }
      const meta = adaptSpellFxMeta(rawMeta, rawProgram);

      const atlases = (rawMeta as { atlases?: unknown }).atlases;
      const pages: Record<string, Texture> = {};
      for (const atlas of Array.isArray(atlases) ? atlases : []) {
        const jsonUrl = folder + String(atlas);
        const data = await loader.json(jsonUrl);
        if (data === null || data === undefined) {
          throw new Error(`falta ${String(atlas)}`);
        }
        const image = (data as { meta?: { image?: unknown } }).meta?.image;
        if (typeof image !== "string") {
          throw new Error(`${String(atlas)}: falta meta.image`);
        }
        Object.assign(
          pages,
          await loader.atlas(directoryOf(jsonUrl) + image, data, { mipmaps }),
        );
      }
      textures.set(meta.gfx, pages);
      return meta;
    } catch (error) {
      warn(`spellFx: no se pudo cargar el efecto ${gfx}: ${errorText(error)}`);
      return null;
    }
  }

  return {
    load(gfx) {
      let task = cache.get(gfx);
      if (task === undefined) {
        task = read(gfx);
        cache.set(gfx, task);
      }
      return task;
    },
    texture(ref: TextureRef) {
      return textures.get(ref.gfx)?.[ref.tex];
    },
  };
}
