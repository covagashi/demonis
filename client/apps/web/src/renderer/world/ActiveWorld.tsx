import type { LangData, SessionState } from "@dc/game-core";
import { useActiveSession, useActiveSessionDo, useSetting } from "@dc/ui";
import { type ReactElement, useRef } from "react";

import { useHeroWorldTeam } from "../heroes/HeroesHost";
import { useActorMenu, useActorTalk } from "../hud/useActorMenu";
import { WorldHost, type WorldHostProps } from "./WorldHost";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Lo que `ActiveWorld` deja ajustar a los tests (vista, bibliotecas) sin WebGL. */
type HostOverrides = Pick<
  WorldHostProps,
  "createView" | "createLibrary" | "createSprites"
>;

/** `WorldHost` de la sesión activa, para el hueco del mundo de `GameLayout`. */
export function ActiveWorld({
  assetsBaseUrl,
  lang,
  showPerf,
  now,
  animate,
  testHooks = false,
  host = {},
}: {
  /** `window.__dcTest` para los e2e (`NODE_ENV=test`, sprint 18). */
  testHooks?: boolean;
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
  // Sprint 30 (T6a): `display.dayNight` en caliente (T8).
  const dayNight = useSetting("display.dayNight");
  // Sprint 20 (T8): gráficos del seguimiento y equipo para el modelo del mundo (sin modo Héroes,
  // `undefined`).
  const heroTeam = useHeroWorldTeam();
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
  const talkToNpc = useActorTalk({
    getState: () => live.current,
    getLang: () => lang,
    run: send,
  });
  return (
    <WorldHost
      state={state}
      assetsBaseUrl={assetsBaseUrl}
      lang={lang}
      showPerf={showPerf}
      testHooks={testHooks}
      dayNight={dayNight}
      onIntent={send}
      onActorMenu={openActorMenu}
      onActorTalk={talkToNpc}
      {...(now === undefined ? {} : { now })}
      {...(animate === undefined ? {} : { animate })}
      {...(heroTeam === undefined ? {} : { heroTeam })}
      {...host}
      onRetry={() => send({ type: "requestMap" })}
    />
  );
}
