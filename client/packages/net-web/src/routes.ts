/**
 * Tabla de destinos del cliente web (sprint 36, T4). En el navegador no hay sockets: cada
 * `Endpoint` de C1 se traduce a una ruta de la pasarela WebSocket del sprint 35
 * (`docs/adr/0002-pasarela-websocket.md`, punto 2). El login abre `/login`; el game, `/game`,
 * sea cual sea el `host:port` del `AYK` (la pasarela sabe a qué game conectar). El protocolo no
 * cambia: la sesión sigue pidiendo `127.0.0.1:1135` y el `host:port` del `AYK`.
 */

import { type Endpoint, endpointKey } from "@dc/game-core";

export interface GatewayRoutesConfig {
  /** Base de la pasarela, sin barra final: `ws://127.0.0.1:8090` o `wss://pippop.shop`. */
  readonly base: string;
  /** Ruta por rol; por defecto `/login` y `/game`. */
  readonly paths?: Readonly<Partial<Record<Endpoint["role"], string>>>;
  /**
   * Rutas por destino exacto (`endpointKey`, `host:puerto` en minúsculas), por encima del rol:
   * por si un día hay más de un game detrás de la misma pasarela.
   */
  readonly byEndpoint?: Readonly<Record<string, string>>;
}

export interface GatewayRoutes {
  /** URL del WebSocket para `endpoint`, o `null` si la tabla no lo admite. */
  resolve(endpoint: Endpoint): string | null;
}

const DEFAULT_PATHS: Readonly<Record<Endpoint["role"], string>> = {
  login: "/login",
  game: "/game",
};

const BASE_RE = /^wss?:\/\/[^/?#\s]+$/;
const PATH_RE = /^\/[A-Za-z0-9._~/-]*$/;

/** Lanza `RangeError` si la base o alguna ruta no son válidas (error de configuración). */
export function createGatewayRoutes(
  config: GatewayRoutesConfig,
): GatewayRoutes {
  const base = config.base.replace(/\/+$/, "");
  if (!BASE_RE.test(base)) {
    throw new RangeError(`gateway: base no válida: ${config.base}`);
  }
  const paths = { ...DEFAULT_PATHS, ...config.paths };
  const byEndpoint = new Map<string, string>();
  for (const [key, path] of Object.entries(config.byEndpoint ?? {})) {
    byEndpoint.set(key.toLowerCase(), path);
  }
  for (const path of [...Object.values(paths), ...byEndpoint.values()]) {
    if (!PATH_RE.test(path)) {
      throw new RangeError(`gateway: ruta no válida: ${path}`);
    }
  }
  return {
    resolve(endpoint) {
      const path =
        byEndpoint.get(endpointKey(endpoint)) ?? paths[endpoint.role];
      return path === undefined ? null : `${base}${path}`;
    },
  };
}
