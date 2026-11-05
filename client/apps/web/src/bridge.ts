/**
 * `DcBridge` del navegador (sprint 36, T2): lo único que el renderer pide a su entorno, hecho con
 * APIs web. `net` es un `WebSocketTransport` hacia la pasarela (T1 y T4); `store`, `localStorage`;
 * `window`, el título de la pestaña. Sin `assets`, `updates` ni `importer`: el renderer oculta lo
 * que los usa.
 *
 * `secrets` (T3): el navegador no tiene un almacén cifrado. No se guarda ninguna contraseña:
 * `set` rechaza `unavailable` (Héroes lo enseña con «Este equipo no permite recordar
 * contraseñas») y el formulario de login deja que la recuerde el gestor del navegador
 * (`docs/decisions.md`, sprint 36).
 */

import type { Clock } from "@dc/game-core";
import {
  createGatewayRoutes,
  createWebSocketTransport,
  type WebSocketFactory,
} from "@dc/net-web";

import type { DcBridge } from "./contract/api";
import { createWebStore, type StorageLike } from "./store";
import {
  createWebWindowApi,
  type LeaveTarget,
  type WindowHost,
} from "./windowApi";

export interface WebBridgeOptions {
  /** Base de la pasarela ya resuelta (`gatewayBase`). */
  gateway: string;
  assetsBaseUrl: string;
  /** Página de Ko-fi (sprint 42); vacía o ausente, el renderer no enseña «Apoyar» en servidores. */
  kofiUrl?: string;
  version: string;
  /** Commit corto del build (sprint 43, T1). */
  build?: string;
  /** Aviso de versión nueva (sprint 43, T1). */
  updates?: DcBridge["updates"];
  /** Registro de cuentas (sprint 43, T2). */
  register?: DcBridge["register"];
  storage: StorageLike;
  doc: WindowHost;
  focusTarget: Pick<WindowHost, "addEventListener">;
  /** `beforeunload` de `guardLeave` (sprint 39); sin él, `guardLeave` no hace nada. */
  leaveTarget?: LeaveTarget;
  clock: Clock;
  createSocket?: WebSocketFactory;
  /** Informes a la pasarela (sprint 41); sin él, el renderer no informa de nada. */
  telemetry?: DcBridge["telemetry"];
}

const webSecrets: DcBridge["secrets"] = {
  get: async () => undefined,
  set: async () => {
    throw new Error("unavailable");
  },
  delete: async () => {},
};

export function createWebBridge(opts: WebBridgeOptions): DcBridge {
  const routes = createGatewayRoutes({ base: opts.gateway });
  return {
    version: opts.version,
    ...(opts.build === undefined || opts.build === ""
      ? {}
      : { build: opts.build }),
    net: createWebSocketTransport({
      resolveUrl: routes.resolve,
      clock: opts.clock,
      ...(opts.createSocket === undefined
        ? {}
        : { createSocket: opts.createSocket }),
    }),
    store: createWebStore(opts.storage),
    secrets: webSecrets,
    window: createWebWindowApi({
      doc: opts.doc,
      focusTarget: opts.focusTarget,
      clock: opts.clock,
      ...(opts.leaveTarget === undefined
        ? {}
        : { leaveTarget: opts.leaveTarget }),
    }),
    assetsBaseUrl: opts.assetsBaseUrl,
    ...(opts.kofiUrl === undefined || opts.kofiUrl === ""
      ? {}
      : { kofiUrl: opts.kofiUrl }),
    ...(opts.updates === undefined ? {} : { updates: opts.updates }),
    ...(opts.register === undefined ? {} : { register: opts.register }),
    ...(opts.telemetry === undefined ? {} : { telemetry: opts.telemetry }),
  };
}
