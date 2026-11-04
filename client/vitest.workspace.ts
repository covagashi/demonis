import { configDefaults, defineWorkspace } from "vitest/config";

const unit = (name: string, root: string) => ({
  test: {
    name,
    root,
    include: ["test/**/*.test.ts"],
    // Los *.golden.test.ts son PENDIENTE-USUARIO: van en el proyecto transport-golden.
    // Los *.rc.test.ts leen salidas del pipeline: van en proyectos RC aparte (fuera de pnpm check).
    exclude: [
      ...configDefaults.exclude,
      "test/**/*.golden.test.ts",
      "test/**/*.rc.test.ts",
    ],
  },
});

export default defineWorkspace([
  {
    test: {
      name: "protocol",
      root: "packages/protocol",
      include: ["test/**/*.test.ts"],
      // El test de cobertura de goldens es PENDIENTE-USUARIO: va en el proyecto protocol-golden.
      exclude: [...configDefaults.exclude, "test/**/*.golden.test.ts"],
    },
  },
  {
    test: {
      name: "protocol-golden",
      root: "packages/protocol",
      include: ["test/golden/coverage.golden.test.ts"],
    },
  },
  {
    // Tests de transporte y bot sobre capturas reales (los goldens de login, cuenta y entrada los
    // grabó el bot en la revisión final del sprint 32); `path-parity` usa la captura del Flash del 28-oct-2026 (`move/flash-oracle.jsonl`).
    test: {
      name: "transport-golden",
      include: [
        "packages/game-core/test/**/*.golden.test.ts",
        "tools/bot/test/**/*.golden.test.ts",
      ],
    },
  },
  unit("game-core", "packages/game-core"),
  unit("net-node", "packages/net-node"),
  unit("net-web", "packages/net-web"),
  unit("assets-runtime", "packages/assets-runtime"),
  unit("effects-vm", "packages/effects-vm"),
  {
    // Sprint 09 T4: trazas de la maquina de efectos contra los programas que exporta el pipeline.
    test: {
      name: "effects-vm-rc",
      root: "packages/effects-vm",
      include: ["test/rc/**/*.rc.test.ts"],
      pool: "forks",
      testTimeout: 600000,
      passWithNoTests: true,
    },
  },
  unit("world", "packages/world"),
  {
    // Sprint 15: componentes de @dc/ui con Testing Library sobre jsdom.
    test: {
      name: "ui",
      root: "packages/ui",
      include: ["test/**/*.test.{ts,tsx}"],
      environment: "jsdom",
      setupFiles: ["test/setup.ts"],
    },
  },
  unit("oracle-proxy", "tools/oracle-proxy"),
  unit("bot", "tools/bot"),
  unit("release", "tools/release"),
  {
    test: {
      name: "pipeline",
      root: "tools/pipeline",
      include: ["test/unit/**/*.test.ts"],
    },
  },
  {
    test: {
      name: "pipeline-rc",
      root: "tools/pipeline",
      include: ["test/rc/**/*.rc.test.ts"],
      pool: "forks",
      testTimeout: 600000,
      passWithNoTests: true,
    },
  },
  {
    // Sprint 12 T7: los componentes de React (`*.test.tsx`) se prueban con `react-dom/server`.
    test: {
      name: "desktop",
      root: "apps/desktop",
      include: ["test/**/*.test.{ts,tsx}"],
      exclude: [...configDefaults.exclude, "test/**/*.golden.test.ts"],
    },
  },
  {
    // Sprint 36: puente del navegador, CSP y servidor de assets de `dev:web`.
    test: {
      name: "web",
      root: "apps/web",
      include: ["test/**/*.test.ts"],
    },
  },
  {
    test: {
      name: "e2e",
      include: ["**/e2e/**/*.e2e.ts"],
      // Comprueba que Demonis responde antes de lanzar ningún e2e (sprint 04 T4).
      globalSetup: ["tools/bot/e2e/global-setup.ts"],
      pool: "forks",
      poolOptions: { forks: { singleFork: true } },
      testTimeout: 60000,
      passWithNoTests: true,
    },
  },
]);
