/**
 * Banco de rendimiento, escenarios de réplica (sprint 32, T6): `perf-map-busy`, `perf-fight-16` y
 * `perf-map-20` (`tools/bot/scripts/make-perf-scenarios.ts`) a 1920x1080. Tiempos de fotograma por
 * `requestAnimationFrame` durante 60 s (p50, p95, p99), CPU y memoria por proceso
 * (`app.getAppMetrics`). Escribe `perf-<escenario>.json` en `DC_PERF_OUT`; los presupuestos los
 * aplica `pnpm perf -- --compare` (`scripts/perf.ts`), no este fichero.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type ElectronLaunched, launchElectron } from "../harness";
import { expectMapDrawn, repoRoot, requireAssets } from "../worldHarness";
import {
  machineInfo,
  measureFrames,
  size1080,
  UNCAPPED_ARGS,
  writeMachine,
  writeResult,
} from "./perfHarness";

const SCENARIOS = [
  { name: "perf-map-busy", fight: true },
  { name: "perf-fight-16", fight: true },
  { name: "perf-map-20", fight: false },
] as const;

for (const scenario of SCENARIOS) {
  test(`perf: ${scenario.name} frame times at 1920x1080`, async () => {
    test.setTimeout(240_000);
    requireAssets();
    const userData = mkdtempSync(join(tmpdir(), "dc-perf-"));
    let launched: ElectronLaunched | undefined;
    try {
      launched = await launchElectron(
        [
          ...UNCAPPED_ARGS,
          `--dc-user-data=${userData}`,
          `--replay=${resolve(repoRoot, `fixtures/scenarios/${scenario.name}.jsonl`)}`,
        ],
        { DC_PERF: "1" },
      );
      await size1080(launched);
      await expectMapDrawn(launched.page);
      if (scenario.fight) {
        await expect(launched.page.getByText("En combate")).toBeVisible({
          timeout: 30_000,
        });
      }
      // Calentamiento: texturas, atlas de sprites y efectos ya cargados.
      await launched.page.waitForTimeout(8000);
      if (scenario.name === "perf-map-busy")
        writeMachine(await machineInfo(launched));
      const summary = await measureFrames(launched);
      console.log(`[perf] ${scenario.name} ${JSON.stringify(summary.metrics)}`);
      writeResult({
        name: scenario.name,
        measuredAt: new Date().toISOString(),
        metrics: Object.fromEntries(
          Object.entries(summary.metrics).map(([k, v]) => [
            `${scenario.name}.${k}`,
            v,
          ]),
        ),
        extra: summary.extra,
      });
      expect(summary.extra.frames).toBeGreaterThan(100);
    } finally {
      await closeApp(launched);
      rmSync(userData, { recursive: true, force: true });
    }
  });
}
