/**
 * Libro de artesanos de la sesión activa (sprint 48, H39). Se abre solo con `ECK14` (skill 170,
 * `state.world.crafterBook`) y se cierra con el `EV`; «Cerrar», la «x» y Esc mandan `leaveExchange`.
 * «Mensaje privado» rellena el chat con `/w <nombre> ` y «Localizar» pone la bandera del minimapa
 * (AS2 `CrafterCard.as`, `updateCompass`).
 */

import {
  type LangData,
  type SessionState,
  selectCrafterBook,
} from "@dc/game-core";
import { CrafterBook, chatPrefill, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useCallback } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setMapFlag } from "../hud/flagStore";

function CrafterBookHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const pick = useCallback(
    (jobId: number) => void send({ type: "findCrafters", jobId }),
    [send],
  );
  if (state === null || state.phase !== "world") return null;
  const view = selectCrafterBook(state, lang);
  if (view === null) return null;
  const sessionId = state.sessionId;
  return (
    <CrafterBook
      key={sessionId}
      view={view}
      onPickJob={pick}
      onWhisper={(name) => chatPrefill(sessionId, `/w ${name} `)}
      onLocate={(coords) => setMapFlag(sessionId, coords)}
      onClose={() => void send({ type: "leaveExchange" })}
    />
  );
}

export const CrafterBookHost = withDeferredSession(CrafterBookHostBody);
