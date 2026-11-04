/**
 * Configuración del cliente web (sprint 36, T4 y T6). La fija `vite.config.ts` al construir
 * (`__PIPPOP_CONFIG__`), desde las variables `PIPPOP_GATEWAY` y `PIPPOP_ASSETS`.
 */

export interface WebConfig {
  /**
   * Base de la pasarela WebSocket (`ws://127.0.0.1:8090`, `wss://pippop.shop`). Vacía: la del
   * propio origen de la página (el Caddy sirve la web y la pasarela en el mismo dominio).
   */
  readonly gateway: string;
  /** Base de los assets, con barra final (`/assets/` o una URL absoluta). */
  readonly assetsBaseUrl: string;
  readonly version: string;
}

/** Base de la pasarela que se usa en la página de `location`. */
export function gatewayBase(
  config: Pick<WebConfig, "gateway">,
  location: { protocol: string; host: string },
): string {
  if (config.gateway !== "") return config.gateway;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
}
