import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60000,
  projects: [
    // `pnpm test:ui`: todo menos lo que necesita goldens del sprint 01.
    { name: "ui", testIgnore: "**/*.golden.spec.ts" },
    // PENDIENTE-USUARIO: `pnpm --filter @dc/desktop test:ui:golden`.
    { name: "golden", testMatch: "**/*.golden.spec.ts" },
  ],
});
