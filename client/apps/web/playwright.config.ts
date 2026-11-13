import { resolve } from "node:path";

import { defineConfig } from "@playwright/test";

const clientRoot = resolve(import.meta.dirname, "../..");
/**
 * Sprint 39, T5: puerto del build web de las pruebas (`vite preview`, fuera del 5175 de a mano).
 * `PIPPOP_WEB_PORT` lo cambia si otro agente ocupa el 5176 (usar con `DC_UI_ORIGIN`).
 */
const WEB_PORT = Number(process.env.PIPPOP_WEB_PORT ?? 5176);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60000,
  // Sprint 39, T5: el proyecto `ui` abre el build web en Chromium. Sin service worker (las rutas de
  // Playwright no ven lo que él atiende), con los recursos de `assets-out/` y la pasarela del
  // Docker de `server/` para los specs en vivo. Va a `dist-test/` para no pisar `pnpm build:web`.
  webServer: {
    command: `pnpm exec vite build --outDir dist-test --logLevel warn && pnpm exec vite preview --outDir dist-test --port ${WEB_PORT} --strictPort`,
    cwd: import.meta.dirname,
    url: `http://127.0.0.1:${WEB_PORT}/`,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 180_000,
    env: {
      PIPPOP_SW: "0",
      // Sprint 43: versión y registro deterministas (las capturas no cambian con cada commit).
      PIPPOP_COMMIT: "",
      PIPPOP_BUILD_ID: "ui-test",
      PIPPOP_REGISTER: "/register",
      PIPPOP_GATEWAY: process.env.PIPPOP_GATEWAY ?? "ws://127.0.0.1:8090",
      PIPPOP_ASSETS_DIR:
        process.env.PIPPOP_ASSETS_DIR ?? resolve(clientRoot, "assets-out"),
    },
  },
  projects: [{ name: "ui", testIgnore: ["**/*.golden.spec.ts"] }],
});
