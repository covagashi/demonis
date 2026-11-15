/**
 * Cargador de producción de la biblioteca de tiles: `fetch` para los JSON, `loadPageTexture` para
 * las páginas de atlas (sprint 58), `Assets.load` para las imágenes sueltas y `Spritesheet` de Pixi
 * v8. No se exporta en `index.ts`.
 */

import {
  Assets,
  Spritesheet,
  type SpritesheetData,
  type Texture,
} from "pixi.js";

import { loadPageTexture, releasePageTexture } from "./pageTextures";
import type { TileLoader } from "./tileTypes";

export function createDefaultTileLoader(): TileLoader {
  return {
    async json(url) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al pedir ${url}`);
      }
      return response.json() as Promise<unknown>;
    },
    async atlas(imageUrl, data) {
      const image = await loadPageTexture(imageUrl);
      // meta.scale = "2": Spritesheet fija la resolución de la fuente y las texturas miden en px de Flash.
      const sheet = new Spritesheet(image, data as SpritesheetData);
      return (await sheet.parse()) as Record<string, Texture>;
    },
    image(url) {
      return Assets.load<Texture>(url);
    },
    release(url) {
      // Destruye la textura y su fuente: WebGL borra la textura de la GPU. Las texturas de frame
      // de la página apuntan a esa fuente y la biblioteca ya las olvidó. Las imágenes sueltas
      // (`image`) son de `Assets` y `releasePageTexture` las descarga con `Assets.unload`.
      releasePageTexture(url);
    },
  };
}
