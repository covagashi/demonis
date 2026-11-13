/**
 * Zaap y zaapi de la sesión activa (sprint 24, T7). Se abre sola con `WC`/`Wc` (`state.world.zaap`
 * distinto de null) y se cierra con `WV`/`Wv`; «Cerrar», la «x» y Esc mandan `closeZaap`.
 */

import {
  type LangData,
  type SessionState,
  selectZaapView,
} from "@dc/game-core";
import { useActiveSessionDo, ZaapWindow } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

function ZaapHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  if (state === null || state.phase !== "world") return null;
  const view = selectZaapView(state, lang);
  if (view === null) return null;
  return (
    <ZaapWindow
      key={state.sessionId}
      view={view}
      onTravel={(mapId) =>
        void send({
          type: view.kind === "zaap" ? "useZaap" : "useZaapi",
          mapId,
        })
      }
      onClose={() => void send({ type: "closeZaap" })}
    />
  );
}

export const ZaapHost = withDeferredSession(ZaapHostBody);
