/**
 * Compra y venta de casa y teclado de código de la sesión activa (sprint 24, T10). `@dc/ui` es
 * presentacional: aquí se le pasan el estado, el lang y las intenciones (`session.do`).
 */

import type { LangData, SessionState } from "@dc/game-core";
import { HousePanel, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

function HouseHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  if (state === null || state.phase !== "world") return null;
  return <HousePanel state={state} lang={lang} onIntent={send} />;
}

export const HouseHost = withDeferredSession(HouseHostBody);
