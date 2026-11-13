/**
 * Ventana «Apoyar a Pippop» de la sesión activa (sprint 42, T2). Se abre con
 * `useWindowOpen("support")` (menú «+» del banner y botón de la tienda de puntos). El código sale
 * del `EYC` que el servidor manda al entrar al juego; la página de Ko-fi se abre en una pestaña
 * nueva con `openExternal` del shell.
 */

import type { SessionState } from "@dc/game-core";
import { SupportWindow } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useShell } from "../shell/ShellContext";
import { setWindowOpen, useWindowOpen } from "./windowStore";

function SupportHostBody({
  state,
}: {
  state: SessionState | null;
}): ReactElement | null {
  const open = useWindowOpen("support");
  const shell = useShell();
  if (!open || state === null || state.phase !== "world") return null;
  return (
    <SupportWindow
      key={state.sessionId}
      support={state.demonis.donations.support}
      onOpenUrl={(url) => shell.openExternal(url)}
      onClose={() => setWindowOpen("support", false)}
    />
  );
}

export const SupportHost = withDeferredSession(SupportHostBody);
