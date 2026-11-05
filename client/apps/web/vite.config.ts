/**
 * Cliente web (sprint 36, T6). Monta el renderer (`src/renderer`) con el puente del navegador
 * (`src/install.ts`). Variables al construir o arrancar:
 *
 * - `PIPPOP_GATEWAY`: base de la pasarela. Por defecto `ws://127.0.0.1:8090` en `dev:web` (el
 *   Docker de `server/`) y el propio origen en el build (el Caddy sirve web y pasarela juntos).
 * - `PIPPOP_ASSETS`: base de los assets, por defecto `/assets/`.
 * - `PIPPOP_ASSETS_DIR`: carpeta que sirve `/assets/` en `dev:web` y `vite preview`. Por defecto
 *   `assets-out/` en `dev:web` y `assets-web/` (`pnpm pipeline web-publish`) en `vite preview`.
 * - `PIPPOP_SW=0`: build sin service worker (sprint 37).
 * - `PIPPOP_TELEMETRY=0`: sin informes de errores a la pasarela (sprint 41).
 * - `PIPPOP_KOFI_URL`: página de Ko-fi para el botón «Apoyar» de la pantalla de servidores
 *   (sprint 42). Vacía por defecto: sin ella el botón no sale.
 * - `PIPPOP_TURNSTILE_SITEKEY`: clave pública de Cloudflare Turnstile para el formulario de
 *   registro (sprint 43, T2). Sin ella no hay captcha ni se toca la CSP.
 * - `PIPPOP_REGISTER`: URL de `POST /register`. Por defecto `/register` del propio origen (en
 *   `dev:web`, un proxy de Vite a `127.0.0.1:9105`, el login HTTP); con `PIPPOP_GATEWAY` en un
 *   build, el mismo host que la pasarela.
 *
 * El build escribe `version.json` junto a `index.html` (sprint 43, T1): versión, id de build y
 * commit corto. `PIPPOP_BUILD_ID` y `PIPPOP_COMMIT` los fijan (las pruebas de interfaz, para que las
 * capturas no cambien con cada commit; `PIPPOP_COMMIT=` vacío quita el commit de la versión).
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { httpBase, type WebConfig } from "./src/config";
import { assetsMiddleware } from "./vite/assets";
import { webCsp } from "./vite/csp";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, "../..");
const pkg = JSON.parse(
  readFileSync(path.join(here, "package.json"), "utf8"),
) as {
  version: string;
};

/** Commit corto del repositorio, o vacío si no hay repositorio (un tarball) o falla. */
function shortCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: here,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** Login HTTP del Docker de `server/` (`register.port`), al que `dev:web` reenvía `/register`. */
const DEV_REGISTER_TARGET = "http://127.0.0.1:9105";

export default defineConfig(({ command }) => {
  const dev = command === "serve";
  const commit = dev ? "" : (process.env.PIPPOP_COMMIT ?? shortCommit());
  const buildId = dev
    ? ""
    : (process.env.PIPPOP_BUILD_ID ??
      `${Date.now().toString(36)}${commit === "" ? "" : `-${commit}`}`);
  const gatewayEnv = process.env.PIPPOP_GATEWAY;
  const turnstileSiteKey = process.env.PIPPOP_TURNSTILE_SITEKEY ?? "";
  const config: WebConfig = {
    gateway: process.env.PIPPOP_GATEWAY ?? (dev ? "ws://127.0.0.1:8090" : ""),
    assetsBaseUrl: process.env.PIPPOP_ASSETS ?? "/assets/",
    version: pkg.version,
    serviceWorker: !dev && process.env.PIPPOP_SW !== "0",
    telemetry: process.env.PIPPOP_TELEMETRY !== "0",
    kofiUrl: process.env.PIPPOP_KOFI_URL ?? "",
    buildId,
    commit,
    registerUrl:
      process.env.PIPPOP_REGISTER ??
      (dev || gatewayEnv === undefined || gatewayEnv === ""
        ? "/register"
        : `${httpBase(gatewayEnv)}/register`),
    turnstileSiteKey,
  };
  const assetsDir = (fallback: string): string =>
    path.resolve(
      process.env.PIPPOP_ASSETS_DIR ?? path.join(clientRoot, fallback),
    );
  const serveAssets = (): Plugin => ({
    name: "pippop-assets",
    configureServer(server) {
      server.middlewares.use(assetsMiddleware(assetsDir("assets-out")));
    },
    configurePreviewServer(server) {
      server.middlewares.use(assetsMiddleware(assetsDir("assets-web")));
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
          turnstile: turnstileSiteKey !== "",
        }),
      ),
  });
  // Sprint 43, T1: `version.json` con el id de build, para el aviso de versión nueva.
  const versionFile = (): Plugin => ({
    name: "pippop-version",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: `${JSON.stringify({ version: pkg.version, build: buildId, commit }, null, 2)}\n`,
      });
    },
  });
  return {
    root: here,
    plugins: [react(), csp(), serveAssets(), versionFile()],
    define: { __PIPPOP_CONFIG__: JSON.stringify(config) },
    server: {
      host: "127.0.0.1",
      port: 5174,
      strictPort: true,
      fs: { allow: [clientRoot] },
      // Sprint 43, T2: el login HTTP (`POST /register`) del Docker de `server/`.
      proxy: {
        "/register": { target: DEV_REGISTER_TARGET, changeOrigin: true },
      },
    },
    preview: {
      host: "127.0.0.1",
      port: 5175,
      strictPort: true,
      // Sprint 43, T2: las pruebas de interfaz registran cuentas contra el login del Docker.
      proxy: {
        "/register": { target: DEV_REGISTER_TARGET, changeOrigin: true },
      },
    },
    // El código va a `app/`: `/assets/` es de los recursos del juego (sprint 37).
    // El service worker sale como `/sw.js` (su ámbito es la raíz) y sin `import`.
    build: {
      outDir: "dist",
      assetsDir: "app",
      emptyOutDir: true,
      target: "es2023",
      rollupOptions: {
        input: {
          index: path.join(here, "index.html"),
          sw: path.join(here, "src/sw/sw.ts"),
        },
        output: {
          entryFileNames: (chunk) =>
            chunk.name === "sw" ? "sw.js" : "app/[name]-[hash].js",
        },
      },
    },
  };
});
