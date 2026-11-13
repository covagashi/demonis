/**
 * Intercambio con jugador de la sesión activa (sprint 22, T8). `@dc/ui` es presentacional; aquí se
 * pasan el estado de la sesión activa, el lang, las intenciones (`session.do`) y los iconos de
 * objeto. La mochila propia va en la tercera columna de la ventana.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { TradePanel, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";

function TradeHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (state === null || state.phase !== "world") return null;
  return (
    <TradePanel state={state} lang={lang} onIntent={send} iconFor={iconFor} />
  );
}

export const TradeHost = withDeferredSession(TradeHostBody);
