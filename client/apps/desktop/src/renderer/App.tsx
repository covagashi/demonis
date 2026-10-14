import type { LangData } from "@dc/game-core";
import { type ReactElement, useSyncExternalStore } from "react";

import type { SessionRegistry } from "./session/registry";
import { WorldHost } from "./world/WorldHost";

export interface AppProps {
  registry: SessionRegistry;
  version: string;
  assetsBaseUrl: string;
  /** Lang de la cuenta (actores); vacío en los tests. */
  lang?: LangData;
  showPerf: boolean;
}

/** Cascarón mínimo hasta el sprint 15: barra de título y el área del juego. */
export function App({
  registry,
  version,
  assetsBaseUrl,
  lang,
  showPerf,
}: AppProps): ReactElement {
  const state = useSyncExternalStore(
    registry.subscribe,
    registry.activeState,
    registry.activeState,
  );
  return (
    <div className="app">
      <header className="app-bar">
        <h1>Demonis</h1>
        <span>Versión {version}</span>
      </header>
      <WorldHost
        state={state}
        assetsBaseUrl={assetsBaseUrl}
        {...(lang === undefined ? {} : { lang })}
        showPerf={showPerf}
        onRetry={(sessionId) => {
          registry.get(sessionId)?.do({ type: "requestMap" });
        }}
      />
    </div>
  );
}
