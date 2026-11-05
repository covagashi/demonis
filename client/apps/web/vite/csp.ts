/**
 * CSP del cliente web (sprint 36, T6): sin `unsafe-eval`, con `img-src` y `media-src` en el origen de los assets y la pasarela WebSocket en
 * `connect-src`, más `data:` en `connect-src`: Firefox pide con `fetch` las texturas `data:` de
 * Pixi (Chromium no). Sin `unsafe-eval` ni `unsafe-inline` en el build; en `serve`, lo que piden el
 * preámbulo de React refresh y el HMR de Vite, como `DEV_CSP`.
 */

const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** Origen de una URL absoluta (`https://cdn.x`), o `null` si es relativa a la página. */
function originOf(url: string): string | null {
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return null;
  return new URL(url).origin;
}

export function webCsp(opts: {
  /** Base de la pasarela; vacía = mismo origen (`'self'` cubre `ws:` y `wss:` del mismo host). */
  gateway: string;
  assetsBaseUrl: string;
  dev: boolean;
  /**
   * Sprint 43, T2: el build lleva `PIPPOP_TURNSTILE_SITEKEY`: se permite el script, el marco y las
   * llamadas de Cloudflare Turnstile (`challenges.cloudflare.com`). Sin clave, la CSP no cambia.
   */
  turnstile?: boolean;
}): string {
  const assets = originOf(opts.assetsBaseUrl);
  const gateway = opts.gateway === "" ? null : originOf(opts.gateway);
  // Sprint 41: los informes van por HTTP al mismo host que la pasarela (`POST /report`).
  const reports =
    gateway === null ? null : gateway.replace(/^ws(s?):/, "http$1:");
  const join = (...parts: Array<string | null>): string =>
    parts.filter((p): p is string => p !== null).join(" ");
  const cf = opts.turnstile === true ? TURNSTILE_ORIGIN : null;
  const frame = cf === null ? [] : [`frame-src ${cf}`];
  const directives = opts.dev
    ? [
        "default-src 'self'",
        `img-src ${join("'self'", "data:", assets)}`,
        `script-src ${join("'self'", "'unsafe-inline'", cf)}`,
        "style-src 'self' 'unsafe-inline'",
        "worker-src 'self' blob:",
        `media-src ${join("'self'", assets)}`,
        `connect-src ${join("'self'", "data:", assets, gateway, reports, cf, "ws://127.0.0.1:*", "http://127.0.0.1:*", "ws://localhost:*", "http://localhost:*")}`,
      ]
    : [
        "default-src 'self'",
        `img-src ${join("'self'", "data:", assets)}`,
        `script-src ${join("'self'", cf)}`,
        "worker-src 'self' blob:",
        `media-src ${join("'self'", assets)}`,
        `connect-src ${join("'self'", "data:", assets, gateway, reports, cf)}`,
      ];
  return [...directives, ...frame].join("; ");
}
