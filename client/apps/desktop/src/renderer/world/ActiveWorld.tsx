import type { LangData, SessionState } from "@dc/game-core";
import { useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

import { WorldHost } from "./WorldHost";

const selectState = (s: SessionState | null): SessionState | null => s;

/** `WorldHost` de la sesión activa, para el hueco del mundo de `GameLayout`. */
export function ActiveWorld({
  assetsBaseUrl,
  lang,
  showPerf,
  now,
  animate,
}: {
  assetsBaseUrl: string;
  lang: LangData;
  showPerf: boolean;
  /** Reloj de la sesión (por defecto `Date.now`, el `systemClock`). */
  now?: () => number;
  animate?: boolean;
}): ReactElement {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  return (
    <WorldHost
      state={state}
      assetsBaseUrl={assetsBaseUrl}
      lang={lang}
      showPerf={showPerf}
      onIntent={send}
      {...(now === undefined ? {} : { now })}
      {...(animate === undefined ? {} : { animate })}
      onRetry={() => send({ type: "requestMap" })}
    />
  );
}
