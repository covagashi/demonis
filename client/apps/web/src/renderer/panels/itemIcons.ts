/**
 * Iconos de objeto de la app (sprint 21, T6): una biblioteca de `@dc/assets-runtime` por base de
 * assets y un resolutor `templateId -> URL` que lee el lang (`items.I.u[id].t` y `.g`). El hook se
 * repinta cuando llega un atlas.
 */

import {
  createItemIconLibrary,
  type ItemIconLibrary,
} from "@dc/assets-runtime";
import { itemTemplateOf, type LangData } from "@dc/game-core";
import { useCallback, useSyncExternalStore } from "react";

const libraries = new Map<string, ItemIconLibrary>();

export function itemIconLibrary(assetsBaseUrl: string): ItemIconLibrary {
  let library = libraries.get(assetsBaseUrl);
  if (library === undefined) {
    library = createItemIconLibrary(assetsBaseUrl);
    libraries.set(assetsBaseUrl, library);
  }
  return library;
}

/** `(templateId) => URL de datos | null`; cambia de identidad cuando llega un atlas. */
export function useItemIconResolver(
  lang: LangData,
  assetsBaseUrl: string,
): (templateId: number) => string | null {
  const library = itemIconLibrary(assetsBaseUrl);
  const version = useSyncExternalStore(
    library.subscribe,
    library.version,
    library.version,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` renueva la función al llegar un atlas
  return useCallback(
    (templateId: number) => {
      const template = itemTemplateOf(lang, templateId);
      const type = template?.t;
      const gfx = template?.g;
      if (typeof type !== "number" || typeof gfx !== "number") return null;
      return library.url(type, gfx);
    },
    [lang, library, version],
  );
}
