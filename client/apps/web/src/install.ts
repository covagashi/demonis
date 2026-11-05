import { systemClock } from "@dc/game-core";

import { createWebBridge } from "./bridge";
import { gatewayBase, type WebConfig } from "./config";
import { browserStorage } from "./store";
import {
  installTelemetry,
  reportEndpoint,
  telemetryEnabled,
} from "./telemetry/install";
import { createUpdateWatcher, fetchVersionInfo } from "./updates";

declare const __PIPPOP_CONFIG__: WebConfig;

const gateway = gatewayBase(__PIPPOP_CONFIG__, window.location);
// Sprint 41: antes que nada, para ver también los fallos de carga del renderer.
const telemetry = installTelemetry({
  endpoint: telemetryEnabled(
    __PIPPOP_CONFIG__.telemetry,
    window.location.search,
  )
    ? reportEndpoint(gateway)
    : null,
  version: __PIPPOP_CONFIG__.version,
});
if (telemetry !== null) window.__dcTelemetry = telemetry;

// Sprint 43, T1: solo en el build (`dev:web` no tiene `version.json`).
const updates =
  __PIPPOP_CONFIG__.buildId === ""
    ? undefined
    : createUpdateWatcher({
        currentBuild: __PIPPOP_CONFIG__.buildId,
        fetchInfo: fetchVersionInfo,
        doc: document,
        reload: () => window.location.reload(),
      });

window.dc = createWebBridge({
  gateway,
  assetsBaseUrl: __PIPPOP_CONFIG__.assetsBaseUrl,
  kofiUrl: __PIPPOP_CONFIG__.kofiUrl,
  version: __PIPPOP_CONFIG__.version,
  build: __PIPPOP_CONFIG__.commit,
  register: {
    url: __PIPPOP_CONFIG__.registerUrl,
    ...(__PIPPOP_CONFIG__.turnstileSiteKey === ""
      ? {}
      : { turnstileSiteKey: __PIPPOP_CONFIG__.turnstileSiteKey }),
  },
  ...(updates === undefined ? {} : { updates }),
  storage: browserStorage(),
  doc: document,
  focusTarget: window,
  leaveTarget: window,
  clock: systemClock,
  ...(telemetry === null ? {} : { telemetry }),
});
