/**
 * Compra y venta de casa y teclado de código de la sesión activa (sprint 24, T10). `@dc/ui` es
 * presentacional: aquí se le pasan el estado, el lang y las intenciones (`session.do`).
 */

import type { LangData, SessionState } from "@dc/game-core";
import { HousePanel, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

const selectState = (s: SessionState | null): SessionState | null => s;

export function HouseHost({ lang }: { lang: LangData }): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  if (state === null || state.phase !== "world") return null;
  return <HousePanel state={state} lang={lang} onIntent={send} />;
}
