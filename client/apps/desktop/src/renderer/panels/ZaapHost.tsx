/**
 * Zaap y zaapi de la sesión activa (sprint 24, T7). Se abre sola con `WC`/`Wc` (`state.world.zaap`
 * distinto de null) y se cierra con `WV`/`Wv`; «Cerrar», la «x» y Esc mandan `closeZaap`.
 */

import {
  type LangData,
  type SessionState,
  selectZaapView,
} from "@dc/game-core";
import { useActiveSession, useActiveSessionDo, ZaapWindow } from "@dc/ui";
import type { ReactElement } from "react";

const selectState = (s: SessionState | null): SessionState | null => s;

export function ZaapHost({ lang }: { lang: LangData }): ReactElement | null {
  const state = useActiveSession(selectState);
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
