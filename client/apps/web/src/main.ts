/**
 * Entrada del cliente web (sprint 36): instala `window.dc` con el puente del navegador y carga el
 * mismo renderer que la app de escritorio. En el build registra antes el service worker de los
 * assets (sprint 37), para que las primeras peticiones del renderer ya pasen por su caché. Con
 * `?replaySrc=` (pruebas de interfaz, sprint 39) la red es una réplica del escenario.
 */

import "./install";

import { systemClock } from "@dc/game-core";

import type { WebConfig } from "./config";
import { loadReplay } from "./replay";
import { sameOriginPath, startServiceWorker } from "./sw/register";

declare const __PIPPOP_CONFIG__: WebConfig;

await startServiceWorker({
  enabled: __PIPPOP_CONFIG__.serviceWorker,
  assetsPath: sameOriginPath(
    __PIPPOP_CONFIG__.assetsBaseUrl,
    window.location.origin,
  ),
});
const replay = await loadReplay(
  window.location.search,
  async (src) => {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`replaySrc ${res.status}: ${src}`);
    return res.text();
  },
  systemClock,
);
if (replay !== null) {
  window.dc = { ...window.dc, net: replay.transport };
  history.replaceState(
    history.state,
    "",
    `${window.location.pathname}${replay.search}${window.location.hash}`,
  );
}
await import("../../desktop/src/renderer/main");
