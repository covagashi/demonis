import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

/**
 * Capturas del catálogo (sprint 15, T4): una por historia de Ladle, contra el build estático que
 * sirve `ladle preview`. Las aprobadas viven en visual/__screenshots__/ y solo se rehacen con
 * --update-snapshots y justificación en el informe del sprint.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "catalog.spec.ts",
  fullyParallel: true,
  reporter: "list",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}-{platform}{ext}",
  use: {
    baseURL: "http://127.0.0.1:61001",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    colorScheme: "light",
    locale: "es-ES",
  },
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.002,
      animations: "disabled",
      caret: "hide",
    },
  },
  webServer: {
    command: "pnpm exec ladle preview --port 61001 --host 127.0.0.1",
    // Desde la raíz del paquete, donde están .ladle/ y build/.
    cwd: dirname(dirname(fileURLToPath(import.meta.url))),
    url: "http://127.0.0.1:61001",
    // Nunca reutilizar: un servidor viejo serviría un build anterior y las capturas mentirían.
    reuseExistingServer: false,
    timeout: 60000,
  },
});
