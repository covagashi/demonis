import type { LangData, SessionState } from "@dc/game-core";
import { useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useRef } from "react";

import { useActorMenu } from "../hud/useActorMenu";
import { WorldHost, type WorldHostProps } from "./WorldHost";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Lo que `ActiveWorld` deja ajustar a los tests (vista, bibliotecas) sin WebGL. */
type HostOverrides = Pick<
  WorldHostProps,
  "createView" | "createLibrary" | "createSprites" | "testHooks"
>;

/** `WorldHost` de la sesión activa, para el hueco del mundo de `GameLayout`. */
export function ActiveWorld({
  assetsBaseUrl,
  lang,
  showPerf,
  now,
  animate,
  host = {},
}: {
  assetsBaseUrl: string;
  lang: LangData;
  showPerf: boolean;
  /** Reloj de la sesión (por defecto `Date.now`, el `systemClock`). */
  now?: () => number;
  animate?: boolean;
  host?: HostOverrides;
}): ReactElement {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const live = useRef(state);
  live.current = state;
  const openActorMenu = useActorMenu(
    {
      getState: () => live.current,
      getLang: () => lang,
      run: send,
    },
    `${state?.sessionId ?? ""}:${state?.map?.id ?? ""}`,
  );
  return (
    <WorldHost
      state={state}
      assetsBaseUrl={assetsBaseUrl}
      lang={lang}
      showPerf={showPerf}
      onIntent={send}
      onActorMenu={openActorMenu}
      {...(now === undefined ? {} : { now })}
      {...(animate === undefined ? {} : { animate })}
      {...host}
      onRetry={() => send({ type: "requestMap" })}
    />
  );
}
