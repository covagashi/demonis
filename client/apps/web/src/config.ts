/**
 * Configuración del cliente web (sprint 36, T4 y T6). La fija `vite.config.ts` al construir
 * (`__PIPPOP_CONFIG__`), desde las variables `PIPPOP_GATEWAY`, `PIPPOP_ASSETS`, `PIPPOP_SW` y `PIPPOP_KOFI_URL`.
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
  /** Service worker de los assets (sprint 37): en el build, salvo `PIPPOP_SW=0`; nunca en `dev:web`. */
  readonly serviceWorker: boolean;
  /** Informes de errores a la pasarela (sprint 41): siempre, salvo `PIPPOP_TELEMETRY=0`. */
  readonly telemetry: boolean;
  /**
   * Página de Ko-fi del servidor (sprint 42, `PIPPOP_KOFI_URL`). Vacía: el botón «Apoyar» de la
   * pantalla de servidores no sale (dentro del juego la URL llega del servidor, con `EYC`).
   */
  readonly kofiUrl: string;
  /** Id del build (sprint 43, T1): el mismo que escribe `version.json`. Vacío en `dev:web`. */
  readonly buildId: string;
  /** Commit corto del build, o vacío si no se conocía. */
  readonly commit: string;
  /** `POST /register` (sprint 43, T2): `/register` del propio origen, o `PIPPOP_REGISTER`. */
  readonly registerUrl: string;
  /** Clave pública de Turnstile (`PIPPOP_TURNSTILE_SITEKEY`). Vacía: registro sin captcha. */
  readonly turnstileSiteKey: string;
}

/** `ws://h:p` pasa a `http://h:p` y `wss://h` a `https://h`, sin barra final. */
export function httpBase(gateway: string): string {
  return gateway.replace(/^ws(s?):/, "http$1:").replace(/\/+$/, "");
}

/** Base de la pasarela que se usa en la página de `location`. */
export function gatewayBase(
  config: Pick<WebConfig, "gateway">,
  location: { protocol: string; host: string },
): string {
  if (config.gateway !== "") return config.gateway;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
}
