import { systemClock } from "@dc/game-core";

import { createWebBridge } from "./bridge";
import { gatewayBase, type WebConfig } from "./config";
import { browserStorage } from "./store";

declare const __PIPPOP_CONFIG__: WebConfig;

window.dc = createWebBridge({
  gateway: gatewayBase(__PIPPOP_CONFIG__, window.location),
  assetsBaseUrl: __PIPPOP_CONFIG__.assetsBaseUrl,
  version: __PIPPOP_CONFIG__.version,
  storage: browserStorage(),
  doc: document,
  focusTarget: window,
  leaveTarget: window,
  clock: systemClock,
});
