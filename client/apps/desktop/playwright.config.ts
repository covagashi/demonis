import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60000,
  projects: [
    // `pnpm test:ui`: todo menos lo que necesita goldens del sprint 01.
    {
      name: "ui",
      testIgnore: ["**/*.golden.spec.ts", "**/perf/**", "**/parity/**"],
    },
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
