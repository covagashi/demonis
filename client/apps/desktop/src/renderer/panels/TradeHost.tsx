/**
 * Intercambio con jugador de la sesión activa (sprint 22, T8). `@dc/ui` es presentacional; aquí se
 * pasan el estado de la sesión activa, el lang, las intenciones (`session.do`) y los iconos de
 * objeto. La mochila propia va en la tercera columna de la ventana.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { TradePanel, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

export function TradeHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (state === null || state.phase !== "world") return null;
  return (
    <TradePanel state={state} lang={lang} onIntent={send} iconFor={iconFor} />
  );
}
