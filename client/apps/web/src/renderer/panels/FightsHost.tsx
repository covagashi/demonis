/**
 * «Peleas del mapa» de la sesión activa (sprint 47, H18 y H19): ventana `fights` de `windowStore`,
 * que abre el botón de las espadas del banner. Se cierra sola al entrar en una pelea.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { FightsWindow, useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect } from "react";

import { setWindowOpen, useWindowOpen } from "./windowStore";

const selectState = (s: SessionState | null): SessionState | null => s;

export function FightsHost({ lang }: { lang: LangData }): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const open = useWindowOpen("fights");
  const inFight = state?.fight != null;
  useEffect(() => {
    if (inFight) setWindowOpen("fights", false);
  }, [inFight]);
  if (!open || state === null || state.phase !== "world" || inFight)
    return null;
  return (
    <FightsWindow
      key={state.sessionId}
      state={state}
      lang={lang}
      onIntent={send}
      onClose={() => setWindowOpen("fights", false)}
    />
  );
}
