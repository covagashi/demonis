import type { Plugin } from "vite";

/**
 * CSP exacta del build. Sprint 00 T4 fijó `default-src`, `img-src` y `script-src`; el sprint 12 T7
 * añade `worker-src 'self' blob:` (Pixi decodifica las texturas en un worker `blob:`; sin ella la
 * carga se cuelga sin error) y `connect-src 'self' dca:` (`fetch` de los `.json` y las imágenes).
 * Sin `unsafe-eval`: `@dc/world` importa `pixi.js/unsafe-eval`.
 */
export const T4_CSP =
  "default-src 'self'; img-src 'self' data: dca:; script-src 'self'; worker-src 'self' blob:; media-src 'self' dca:; connect-src 'self' dca:";

/**
 * CSP relajada solo en `serve`: el preámbulo de React refresh es un script inline
 * y el HMR de Vite habla por ws://localhost:* y http://localhost:*.
 */
export const DEV_CSP =
  "default-src 'self'; img-src 'self' data: dca:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; media-src 'self' dca:; connect-src 'self' dca: ws://localhost:* http://localhost:*";

export function relaxCspForDev(html: string): string {
  return html.replace(T4_CSP, DEV_CSP);
}

export function devCspPlugin(): Plugin {
  return {
    name: "dc-dev-csp",
    apply: "serve",
    transformIndexHtml: relaxCspForDev,
  };
}
