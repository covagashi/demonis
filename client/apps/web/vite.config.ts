/**
 * Cliente web (sprint 36, T6). Monta el renderer de `apps/desktop` con el puente del navegador
 * (`src/install.ts`). Variables al construir o arrancar:
 *
 * - `PIPPOP_GATEWAY`: base de la pasarela. Por defecto `ws://127.0.0.1:8090` en `dev:web` (el
 *   Docker de `server/`) y el propio origen en el build (el Caddy sirve web y pasarela juntos).
 * - `PIPPOP_ASSETS`: base de los assets, por defecto `/assets/`.
 * - `PIPPOP_ASSETS_DIR`: carpeta que sirve `/assets/` en `dev:web` y `vite preview`, por
 *   defecto `assets-out/` del cliente.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import type { WebConfig } from "./src/config";
import { assetsMiddleware } from "./vite/assets";
import { webCsp } from "./vite/csp";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, "../..");
const pkg = JSON.parse(
  readFileSync(path.join(here, "package.json"), "utf8"),
) as {
  version: string;
};

export default defineConfig(({ command }) => {
  const dev = command === "serve";
  const config: WebConfig = {
    gateway: process.env.PIPPOP_GATEWAY ?? (dev ? "ws://127.0.0.1:8090" : ""),
    assetsBaseUrl: process.env.PIPPOP_ASSETS ?? "/assets/",
    version: pkg.version,
  };
  const assetsDir = path.resolve(
    process.env.PIPPOP_ASSETS_DIR ?? path.join(clientRoot, "assets-out"),
  );
  const serveAssets = (): Plugin => ({
    name: "pippop-assets",
    configureServer(server) {
      server.middlewares.use(assetsMiddleware(assetsDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(assetsMiddleware(assetsDir));
    },
  });
  const csp = (): Plugin => ({
    name: "pippop-csp",
    transformIndexHtml: (html) =>
      html.replace(
        "%PIPPOP_CSP%",
        webCsp({
          gateway: config.gateway,
          assetsBaseUrl: config.assetsBaseUrl,
          dev,
        }),
      ),
  });
  return {
    root: here,
    plugins: [react(), csp(), serveAssets()],
    define: { __PIPPOP_CONFIG__: JSON.stringify(config) },
    server: {
      host: "127.0.0.1",
      port: 5174,
      strictPort: true,
      fs: { allow: [clientRoot] },
    },
    preview: { host: "127.0.0.1", port: 5175, strictPort: true },
    // El código va a `app/`: `/assets/` es de los recursos del juego (sprint 37).
    build: {
      outDir: "dist",
      assetsDir: "app",
      emptyOutDir: true,
      target: "es2023",
    },
  };
});
