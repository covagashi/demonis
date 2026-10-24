/**
 * Taller de forjamagia moderno de la sesión activa (sprint 26, T6). Se abre cuando existe
 * `state.demonis.fm` fuera de la fase `native` (el `ECK3` de un taller de forjamagia lo crea) y se
 * cierra con el `EV` del servidor. La primera lectura (`fmRead`, `YFM|S`) la lanza esta ventana al
 * ver `phase: "opening"`; la serie, los reenvíos y el tiempo de espera los lleva el conductor
 * `attachFmSeriesDriver` que `session/fmDrivers.ts` engancha a cada sesión. La «x», Esc y «Cerrar»
 * mandan `fmClose` (`YFM|X|<sesión>` y `EV`).
 *
 * `fmClose` deja `phase: "opening"` hasta que llega el `EV`; para no confundirlo con una apertura
 * (y mandar un `YFM|S` tras el `EV`), la ventana recuerda que se está cerrando y se oculta.
 */

import { type LangData, type SessionState, selectFmView } from "@dc/game-core";
import { FmWindow, useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { useItemIconResolver } from "./itemIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

export function FmHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const fm = state?.demonis.fm ?? null;
  const phase = fm?.phase ?? null;
  const sessionId = state?.sessionId ?? null;
  const [closing, setClosing] = useState<string | null>(null);
  const lastPhase = useRef<{ session: string | null; phase: string | null }>({
    session: null,
    phase: null,
  });

  // El `EV` borra el taller: se olvida el cierre en curso.
  useEffect(() => {
    if (fm === null) setClosing(null);
  }, [fm]);

  // Primera lectura del taller (y la vuelta desde el nativo, que deja `opening`): una vez por
  // entrada en `opening`. Un rechazo local (`tooFast`) es inofensivo; el conductor reenvía a 1 s.
  useEffect(() => {
    const prev = lastPhase.current;
    lastPhase.current = { session: sessionId, phase };
    if (phase !== "opening" || closing === sessionId) return;
    if (prev.session === sessionId && prev.phase === "opening") return;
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
      onClose={() => {
        // Antes de mandar: el cambio a `opening` de `fmClose` no debe disparar una lectura.
        setClosing(state.sessionId);
        if (!send({ type: "fmClose" }).ok) setClosing(null);
      }}
    />
  );
}
