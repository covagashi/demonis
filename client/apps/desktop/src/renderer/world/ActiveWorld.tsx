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
}: {
  assetsBaseUrl: string;
  lang: LangData;
  showPerf: boolean;
}): ReactElement {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  return (
    <WorldHost
      state={state}
      assetsBaseUrl={assetsBaseUrl}
      lang={lang}
      showPerf={showPerf}
      onRetry={() => send({ type: "requestMap" })}
    />
  );
}
