/**
 * «Peleas del mapa» de la sesión activa (sprint 47, H18 y H19): ventana `fights` de `windowStore`,
 * que abre el botón de las espadas del banner. Se cierra sola al entrar en una pelea.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { FightsWindow, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setWindowOpen, useWindowOpen } from "./windowStore";

function FightsHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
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

export const FightsHost = withDeferredSession(FightsHostBody);
