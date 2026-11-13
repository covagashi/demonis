/**
 * Taller de forjamagia moderno de la sesión activa (sprint 26, T6). Se abre cuando existe
 * `state.demonis.fm` fuera de la fase `native` (el `ECK3` de un taller de forjamagia lo crea) y se
 * cierra con el `EV` del servidor. La primera lectura (`fmRead`, `YFM|S`) la lanza esta ventana al
 * ver `phase: "opening"`; la serie, los reenvíos y el tiempo de espera los lleva el conductor
 * `attachFmSeriesDriver` que `session/fmDrivers.ts` engancha a cada sesión. La «x», Esc y «Cerrar»
 * mandan `fmClose` (`YFM|X|<sesión>` y `EV`), igual que las del taller nativo en `CraftHost` (T7).
 *
 * `fmClose` deja `phase: "opening"` hasta que llega el `EV`; para no confundirlo con una apertura
 * (y mandar un `YFM|S` tras el `EV`), la ventana recuerda que se está cerrando y se oculta.
 */

import { type LangData, type SessionState, selectFmView } from "@dc/game-core";
import { FmWindow, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect, useRef } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { clearFmClosing, closeFmWorkshop, useFmClosing } from "./fmClosing";
import { useItemIconResolver } from "./itemIcons";

function FmHostBody({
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
  const fm = state?.demonis.fm ?? null;
  const phase = fm?.phase ?? null;
  const sessionId = state?.sessionId ?? null;
  const closing = useFmClosing();
  const lastPhase = useRef<{ session: string | null; phase: string | null }>({
    session: null,
    phase: null,
  });

  // El `EV` borra el taller: se olvida el cierre en curso.
  useEffect(() => {
    if (fm === null) clearFmClosing();
  }, [fm]);

  // Primera lectura del taller: una vez por entrada en `opening`. La vuelta desde el nativo
  // (`fmToModern`) ya manda su propio `YFM|S` y el cierre desde el nativo (`fmClose`) no debe leer,
  // así que `native` -> `opening` no lanza lectura. Un rechazo local (`tooFast`) es inofensivo; el
  // conductor reenvía a 1 s.
  useEffect(() => {
    const prev = lastPhase.current;
    lastPhase.current = { session: sessionId, phase };
    if (phase !== "opening" || closing === sessionId) return;
    if (prev.session === sessionId && prev.phase === "opening") return;
    if (prev.session === sessionId && prev.phase === "native") return;
    send({ type: "fmRead" });
  }, [phase, sessionId, closing, send]);

  if (state === null || state.phase !== "world" || fm === null) return null;
  if (fm.phase === "native" || closing === state.sessionId) return null;
  const view = selectFmView(state, lang);
  if (view === null) return null;
  return (
    <FmWindow
      key={state.sessionId}
      view={view}
      iconFor={iconFor}
      onIntent={send}
      // Antes de mandar: el cambio a `opening` de `fmClose` no debe disparar una lectura.
      onClose={() => closeFmWorkshop(state.sessionId, send)}
    />
  );
}

export const FmHost = withDeferredSession(FmHostBody);
