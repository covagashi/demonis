/**
 * Paneles de pelea de T6 para el hueco `hudWindows` de `GameLayout`: resultado, diálogo de duelo y
 * botón de opciones. Un único componente para que `GameLayout` solo lo incluya.
 */

import type { LangData } from "@dc/game-core";
import type { ReactElement } from "react";

import { DuelHost } from "./DuelHost";
import { FightOptionsButton } from "./FightOptionsButton";
import { FightResultHost } from "./FightResultHost";

export function FightPanels({ lang }: { lang: LangData }): ReactElement {
  return (
    <>
      <FightResultHost lang={lang} />
      <DuelHost />
      <FightOptionsButton />
    </>
  );
}
