import { resolve } from "node:path";

import { defineConfig } from "@playwright/test";

const clientRoot = resolve(import.meta.dirname, "../..");
/** Sprint 39, T5: puerto del build web de las pruebas (`vite preview`, fuera del 5175 de a mano). */
const WEB_PORT = 5176;

/** Solo escritorio: sin el build web (`--project=electron`, `perf`, `soak`, `parity-live`, `golden`). */
const electronOnly = process.argv.some((arg) =>
  /^--project=(electron|perf|soak|parity-live|golden)$/.test(arg),
);

/** Specs que solo existen en Electron (TCP del `main`, recursos y actualizaciones, ventana). */
const ELECTRON_SPECS = [
  "**/smoke.spec.ts",
  "**/sprint03.spec.ts",
  "**/sprint31.spec.ts",
  "**/sprint31-t1.spec.ts",
  "**/world-perf.spec.ts",
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60000,
  // Sprint 39, T5: el proyecto `ui` abre el build web en Chromium. Sin service worker (las rutas de
  // Playwright no ven lo que él atiende), con los recursos de `assets-out/` y la pasarela del
  // Docker de `server/` para los specs en vivo. Va a `dist-test/` para no pisar `pnpm build:web`.
  ...(electronOnly
    ? {}
    : {
        webServer: {
          command: `pnpm exec vite build --outDir dist-test --logLevel warn && pnpm exec vite preview --outDir dist-test --port ${WEB_PORT} --strictPort`,
          cwd: resolve(clientRoot, "apps/web"),
          url: `http://127.0.0.1:${WEB_PORT}/`,
          reuseExistingServer: process.env.CI === undefined,
          timeout: 180_000,
          env: {
            PIPPOP_SW: "0",
            PIPPOP_GATEWAY: process.env.PIPPOP_GATEWAY ?? "ws://127.0.0.1:8090",
            PIPPOP_ASSETS_DIR:
              process.env.PIPPOP_ASSETS_DIR ??
              resolve(clientRoot, "assets-out"),
          },
        },
      }),
  projects: [
    // `pnpm test:ui`: el build web en Chromium, salvo goldens del sprint 01, medidas y escritorio.
    {
      name: "ui",
      testIgnore: [
        "**/*.golden.spec.ts",
        "**/perf/**",
        "**/parity/**",
        ...ELECTRON_SPECS,
      ],
    },
    // Sprint 39, T5: `pnpm --filter @dc/desktop test:ui:electron` (lo que solo tiene escritorio,
    // hasta que el sprint 43 retire Electron).
    { name: "electron", testMatch: ELECTRON_SPECS },
    // Sprint 32, T6: `pnpm perf` (banco de rendimiento; minutos y máquina quieta, no va en test:ui).
    { name: "perf", testMatch: "**/perf/**/*.spec.ts", timeout: 600_000 },
    // Sprint 32, T6: `pnpm soak` (8 héroes, 30 min contra Demonis local; solo por su comando).
    { name: "soak", testMatch: "**/perf/soak.long.ts", timeout: 0 },
    // Sprint 33, T2: capturas en vivo contra el Docker de `server/` (no van en test:ui).
    {
      name: "parity-live",
      testMatch: "**/parity/**/*.spec.ts",
      timeout: 900_000,
    },
    // PENDIENTE-USUARIO: `pnpm --filter @dc/desktop test:ui:golden`.
    { name: "golden", testMatch: "**/*.golden.spec.ts" },
  ],
});
