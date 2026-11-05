/**
 * Banco de rendimiento, arranque y cambio de mapa (sprint 32, T6).
 *
 * - Arranque en frío: del lanzamiento de Electron (con datos de usuario nuevos y los recursos ya
 *   instalados) a la pantalla de login visible; 5 arranques, mediana y máximo.
 * - Cambio de mapa: del `GDM` corto que llega a la página al segundo fotograma pintado tras
 *   construirse la escena del mapa nuevo (el instante en que el contador `perf-scene` ya dice el
 *   mapa nuevo, más dos `requestAnimationFrame`); 20 cambios en una réplica sobre seis mapas de
 *   `fixtures/maps/`; p95 y mediana. Los primeros cambios a cada mapa son visitas en frío.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type { FixtureRecord } from "@dc/protocol";
import { serializeRecord } from "@dc/protocol";
import { expect, test } from "@playwright/test";

import { buildScenario } from "../../../../tools/bot/scripts/make-map-scenario";
import { closeApp, type ElectronLaunched, launchElectron } from "../harness";
import { expectMapDrawn, repoRoot, requireAssets } from "../worldHarness";
import { percentile } from "./budgets";
import { size1080, UNCAPPED_ARGS, writeResult } from "./perfHarness";

const r1 = (n: number): number => Math.round(n * 10) / 10;
const median = (values: readonly number[]): number =>
  percentile(
    [...values].sort((a, b) => a - b),
    50,
  );

test("perf: cold start to the login screen", async () => {
  test.setTimeout(240_000);
  requireAssets();
  const times: number[] = [];
  for (let run = 0; run < 5; run++) {
    const userData = mkdtempSync(join(tmpdir(), "dc-perf-start-"));
    let launched: ElectronLaunched | undefined;
    try {
      const t0 = Date.now();
      launched = await launchElectron([`--dc-user-data=${userData}`]);
      await launched.page
        .getByRole("textbox", { name: "Cuenta" })
        .waitFor({ state: "visible", timeout: 30_000 });
      times.push(Date.now() - t0);
    } finally {
      await closeApp(launched);
      rmSync(userData, { recursive: true, force: true });
    }
  }
  console.log(`[perf] startup ${JSON.stringify(times)}`);
  writeResult({
    name: "startup",
    measuredAt: new Date().toISOString(),
    metrics: {
      "startup.coldStartMs": Math.round(median(times)),
      "startup.coldStartMaxMs": Math.max(...times),
    },
    extra: { runsMs: times },
  });
});

/** Los seis mapas del viaje y su fondo (como `world-perf.spec.ts`, sin el mapa 1: sin clave). */
const MAPS: ReadonlyArray<readonly [number, number]> = [
  [10000, 341],
  [6, 71],
  [4, 0],
  [7411, 71],
  [8954, 0],
  [7787, 0],
];
const CHANGES = 20;
const SPACING_MS = 3500;

function travelScenario(): string {
  const records: FixtureRecord[] = [];
  for (let i = 0; i <= CHANGES; i++) {
    const [id, bg] = MAPS[i % MAPS.length] as readonly [number, number];
    const map = JSON.parse(
      readFileSync(resolve(repoRoot, `fixtures/maps/${id}.json`), "utf8"),
    );
    const all = buildScenario(map, { backgroundId: bg, gdf: [], animated: 0 });
    if (i === 0) {
      records.push(...all);
      continue;
    }
    const from = all.findIndex(
      (r) => r.dir === "in" && r.line.startsWith(`GDM|${id}|`),
    );
    const enter = all.slice(from).filter((r) => r.dir === "in");
    const base = (records.at(-1)?.t ?? 0) + SPACING_MS;
    const t0 = enter[0]?.t ?? 0;
    for (const r of enter) records.push({ ...r, t: base + (r.t - t0) });
  }
  const dir = mkdtempSync(join(tmpdir(), "dc-perf-travel-"));
  const file = join(dir, "perf-map-change.jsonl");
  writeFileSync(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  return file;
}

interface MapChanges {
  pending: Array<{ id: number; t: number }>;
  results: Array<{ id: number; ms: number; scene: string }>;
}

declare global {
  interface Window {
    __mapChanges?: MapChanges;
  }
}

test("perf: map change from GDM to the first painted frame", async () => {
  test.setTimeout(300_000);
  requireAssets();
  const file = travelScenario();
  const userData = mkdtempSync(join(tmpdir(), "dc-perf-map-"));
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron(
      [...UNCAPPED_ARGS, `--dc-user-data=${userData}`, `--replay=${file}`],
      { DC_PERF: "1" },
    );
    await size1080(launched);
    await expectMapDrawn(launched.page);
    // El primer mapa es la entrada al mundo: no cuenta. Desde aquí, un cambio cada 3,5 s.
    await launched.page.evaluate(() => {
      const state: MapChanges = { pending: [], results: [] };
      window.__mapChanges = state;
      window.dc.net.onLine((_sessionId, line) => {
        const m = /^GDM\|(\d+)\|[^|]*\|[0-9a-f]*$/i.exec(line);
        if (m?.[1] !== undefined) {
          state.pending.push({ id: Number(m[1]), t: performance.now() });
        }
      });
      new MutationObserver(() => {
        const text =
          document.querySelector('[data-testid="perf-scene"]')?.textContent ??
          "";
        const m = /mapa (\d+) /.exec(text);
        const head = state.pending[0];
        if (m?.[1] === undefined || head === undefined) return;
        if (Number(m[1]) !== head.id) return;
        state.pending.shift();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            state.results.push({
              id: head.id,
              ms: performance.now() - head.t,
              scene: text.trim(),
            });
          }),
        );
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    await expect
      .poll(
        () =>
          launched?.page.evaluate(
            () => window.__mapChanges?.results.length ?? 0,
          ),
        { timeout: 150_000, intervals: [1000] },
      )
      .toBeGreaterThanOrEqual(CHANGES);
    const results = await launched.page.evaluate(
      () => window.__mapChanges?.results ?? [],
    );
    const ms = results.slice(0, CHANGES).map((r) => r.ms);
    const sorted = [...ms].sort((a, b) => a - b);
    console.log(
      `[perf] mapChange ${JSON.stringify(results.map((r) => `${r.id}:${r1(r.ms)}`))}`,
    );
    writeResult({
      name: "mapChange",
      measuredAt: new Date().toISOString(),
      metrics: {
        "mapChange.p95Ms": r1(percentile(sorted, 95)),
        "mapChange.medianMs": r1(percentile(sorted, 50)),
        "mapChange.maxMs": r1(sorted.at(-1) ?? 0),
      },
      extra: {
        changes: results.map((r) => ({
          map: r.id,
          ms: r1(r.ms),
          scene: r.scene,
        })),
      },
    });
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
  }
});
