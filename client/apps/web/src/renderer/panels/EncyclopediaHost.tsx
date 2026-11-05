/**
 * Enciclopedia (sprint 27, T7). Dato estático compartido: no depende de la sesión. La abre el menú
 * «+» del banner (`openWindow("encyclopedia")`, T8) y se cierra con la «x», Esc o `setWindowOpen`.
 * Los JSON salen de `<assetsBaseUrl>demonis/…` (`assets-out/demonis/`): el índice del bestiario se
 * pide al abrir y cada ficha al elegirla; `items.json` y `sources.json`, solo al usar objetos.
 */

import type { LangData } from "@dc/game-core";
import {
  createEncyclopediaData,
  type EncyclopediaData,
  EncyclopediaWindow,
} from "@dc/ui";
import { type ReactElement, useMemo } from "react";

import { useItemIconResolver } from "./itemIcons";
import { setWindowOpen, useWindowOpen } from "./windowStore";

const closeEncyclopedia = (): void => setWindowOpen("encyclopedia", false);

/** Lector de JSON relativo a `assets-out/demonis/`. */
export function demonisJsonLoader(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
): (path: string) => Promise<unknown> {
  return async (path) => {
    const url = `${assetsBaseUrl}demonis/${path}`;
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return (await res.json()) as unknown;
  };
}

export function EncyclopediaHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const open = useWindowOpen("encyclopedia");
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  // Un solo cargador por base de assets: la caché de fichas sobrevive a cerrar y abrir la ventana.
  const data = useMemo<EncyclopediaData>(
    () => createEncyclopediaData(demonisJsonLoader(assetsBaseUrl)),
    [assetsBaseUrl],
  );
  if (!open) return null;
  return (
    <EncyclopediaWindow
      data={data}
      lang={lang}
      assetsBaseUrl={assetsBaseUrl}
      iconFor={iconFor}
      onClose={closeEncyclopedia}
    />
  );
}
