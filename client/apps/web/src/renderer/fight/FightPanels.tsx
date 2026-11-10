/**
 * Paneles de pelea de T6 para el hueco `hudWindows` de `GameLayout`: resultado, diálogo de duelo y,
 * desde el sprint 50, la ficha del luchador.
 * Un único componente para que `GameLayout` solo lo incluya. El botón de opciones de pelea va en el
 * hueco `options` de `FightHud` (`ActiveFightHud`).
 */

import type { LangData } from "@dc/game-core";
import type { ReactElement } from "react";

import { DuelHost } from "./DuelHost";
import { FighterInfoHost } from "./FighterInfoHost";
import { FightResultHost } from "./FightResultHost";

export function FightPanels({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement {
  return (
    <>
      <FightResultHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
      <DuelHost />
      <FighterInfoHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
    </>
  );
}
