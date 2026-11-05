/**
 * Entrada del cliente web (sprint 36): instala `window.dc` con el puente del navegador y carga el
 * mismo renderer que la app de escritorio. En el build registra antes el service worker de los
 * assets (sprint 37), para que las primeras peticiones del renderer ya pasen por su caché.
 */

import "./install";

import type { WebConfig } from "./config";
import { sameOriginPath, startServiceWorker } from "./sw/register";

declare const __PIPPOP_CONFIG__: WebConfig;

await startServiceWorker({
  enabled: __PIPPOP_CONFIG__.serviceWorker,
  assetsPath: sameOriginPath(
    __PIPPOP_CONFIG__.assetsBaseUrl,
    window.location.origin,
  ),
});
await import("../../desktop/src/renderer/main");
