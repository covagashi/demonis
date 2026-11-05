/**
 * Medida de rendimiento del mundo en la app, con ventana y GPU real (sprint 12, T7): construcción
 * de la escena del mapa 10000 con 15 objetos animados y sin ellos, fotogramas por segundo y
 * memoria de la GPU (con los objetos compuestos por piezas del sprint 13, T10); y (revisión final, pregunta 23) un viaje por seis mapas de
 * `fixtures/maps/` para ver que la memoria de vídeo no crece sin techo. Los números salen por la
 * salida del test (`[perf] ...`) y van al informe. Los umbrales son una red de seguridad; la medida
 * de referencia está en el informe.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { decodeMapData, decryptMapData } from "@dc/game-core/rules";
import type { FixtureRecord } from "@dc/protocol";
import { serializeRecord } from "@dc/protocol";
import { expect, type Page, test } from "@playwright/test";

import { buildScenario } from "../../../tools/bot/scripts/make-map-scenario";
import { syntheticLines } from "../../../tools/world-review/src/synthetic";
import { closeApp, type ElectronLaunched, launchElectron } from "./harness";
import {
  cleanTempDirs,
  expectMapDrawn,
  repoRoot,
  requireAssets,
} from "./worldHarness";

test.afterEach(cleanTempDirs);

/**
 * `DC_PERF_UNCAPPED=1` quita el límite de fotogramas y la sincronía vertical de Chromium: mide lo
 * que tarda de verdad cada fotograma en lugar de lo que deja pasar el monitor.
 */
const uncapped =
  process.env.DC_PERF_UNCAPPED === "1"
    ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"]
    : [];

interface Gpu {
  /** Bytes privados y conjunto de trabajo del proceso de la GPU (KB que da Electron). */
  privateMb: number;
  workingSetMb: number;
  /** Uso dedicado de la GPU (contador de Windows `GPU Process Memory`) de todos los procesos de la app. */
  dedicatedMb: number;
  sharedMb: number;
}

async function gpuMemory(launched: ElectronLaunched): Promise<Gpu> {
  const metrics = await launched.app.evaluate(({ app }) => {
    const all = app.getAppMetrics();
    const gpu = all.find((m) => m.type === "GPU");
    return {
      pids: all.map((m) => m.pid),
      privateKb: gpu?.memory.privateBytes ?? 0,
      workingSetKb: gpu?.memory.workingSetSize ?? 0,
    };
  });
  const sum = (counter: string): number => {
    if (process.platform !== "win32") return 0;
    const script = `$t=0; foreach($p in @(${metrics.pids.join(",")})){ $s=(Get-Counter "\\GPU Process Memory(pid_$($p)_*)\\${counter}" -ErrorAction SilentlyContinue).CounterSamples; foreach($x in $s){$t+=$x.CookedValue} }; [math]::Round($t/1MB)`;
    return Number(
      execFileSync("powershell", ["-NoProfile", "-Command", script], {
        encoding: "utf8",
      }).trim(),
    );
  };
  return {
    privateMb: Math.round(metrics.privateKb / 1024),
    workingSetMb: Math.round(metrics.workingSetKb / 1024),
    dedicatedMb: sum("Dedicated Usage"),
    sharedMb: sum("Shared Usage"),
  };
}

const num = (text: string, re: RegExp): number =>
  Number(re.exec(text)?.[1] ?? Number.NaN);

/** Cinco muestras de un segundo del contador de la página tras un calentamiento de 5 s. */
async function measureFps(
  page: Page,
): Promise<{ fps: number; samples: number[] }> {
  await page.waitForTimeout(5000);
  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1100);
    samples.push(
      num(
        (await page.getByTestId("perf-fps").textContent()) ?? "",
        /([\d.]+) fps/,
      ),
    );
  }
  const fps = samples.reduce((a, b) => a + b, 0) / samples.length;
  return { fps: Number(fps.toFixed(1)), samples };
}

async function writeMap10000(animated: number): Promise<string> {
  const map = JSON.parse(
    readFileSync(resolve(repoRoot, "fixtures/maps/10000.json"), "utf8"),
  );
  const records = buildScenario(map, { backgroundId: 341, gdf: [], animated });
  // Segunda entrada en el mismo mapa a los 4 s: reconstruye con las texturas ya cargadas.
  const last = records.at(-1)?.t ?? 0;
  const reenter = records
    .filter((r) => r.dir === "in" && r.ch === "game")
    .slice(-6);
  const firstT = reenter[0]?.t ?? 0;
  for (const r of reenter)
    records.push({ ...r, t: last + 4000 + (r.t - firstT) });
  const dir = await mkdtemp(join(tmpdir(), "dc-perf-"));
  const file = join(dir, `map-10000-anim${animated}.jsonl`);
  await writeFile(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  return file;
}

/**
 * Mapas del viaje y su fondo (`GDM` completo; los de `fixtures/maps/`, medidos en T1). Sin el mapa 1:
 * su fixture no trae clave (`keyHex` vacío) y el `GDM` corto sin clave es `malformed`.
 */
const TRAVEL: ReadonlyArray<readonly [number, number]> = [
  [10000, 341],
  [6, 71],
  [4, 0],
  [7411, 71],
  [8954, 0],
  [7787, 0],
  [10000, 341],
];

/** Un escenario que entra en el primer mapa y cambia de mapa cada 4 s (`GDM` corto a `GDK`). */
async function writeTravel(): Promise<string> {
  const records: FixtureRecord[] = [];
  for (const [i, [id, bg]] of TRAVEL.entries()) {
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
    const base = (records.at(-1)?.t ?? 0) + 4000;
    const t0 = enter[0]?.t ?? 0;
    for (const r of enter) records.push({ ...r, t: base + (r.t - t0) });
  }
  const dir = await mkdtemp(join(tmpdir(), "dc-perf-"));
  const file = join(dir, "travel.jsonl");
  await writeFile(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  return file;
}

async function measureMap(animated: number): Promise<Record<string, unknown>> {
  const file = await writeMap10000(animated);
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([...uncapped, `--replay=${file}`], {
      DC_PERF: "1",
    });
    const { page } = launched;
    await expectMapDrawn(page);
    const scene = page.getByTestId("perf-scene");
    const cold = (await scene.textContent()) ?? "";
    await expect
      .poll(async () => (await scene.textContent()) ?? "", { timeout: 20000 })
      .not.toBe(cold);
    await expectMapDrawn(page);
    const hot = (await scene.textContent()) ?? "";
    const { fps, samples } = await measureFps(page);
    return {
      animatedObjects: animated,
      cold,
      hot,
      coldBuildMs: num(cold, /construcción ([\d.]+) ms/),
      hotBuildMs: num(hot, /construcción ([\d.]+) ms/),
      animatedInScene: num(hot, /· (\d+)\s+animados/),
      videoMb: num(hot, /vídeo (\d+) MB/),
      spriteMb: num(hot, /sprites (\d+) MB/),
      fps,
      samples,
      gpu: await gpuMemory(launched),
    };
  } finally {
    await closeApp(launched);
  }
}

test("world-perf: map 10000 with 15 animated objects", async () => {
  test.setTimeout(240000);
  requireAssets();

  let baseline: ElectronLaunched | undefined;
  let base: Record<string, unknown> = {};
  try {
    baseline = await launchElectron(uncapped, { DC_PERF: "1" });
    await baseline.page.waitForTimeout(2000);
    const { fps } = await measureFps(baseline.page);
    base = { emptyAppFps: fps, gpu: await gpuMemory(baseline) };
  } finally {
    await closeApp(baseline);
  }
  console.log(`[perf] baseline ${JSON.stringify(base)}`);

  const still = await measureMap(0);
  console.log(`[perf] static ${JSON.stringify(still)}`);
  const animated = await measureMap(15);
  console.log(`[perf] animated ${JSON.stringify(animated)}`);

  expect(animated.animatedInScene).toBe(15);
  // Sprint 13, T10: el 242 y el 591 van por piezas (`tiles/composed/`); sin actores en la escena,
  // los sprites son solo sus páginas (6,1 y 0,3 MiB medidos en T9). Antes, 1.977 a 2.242 MB.
  expect(animated.spriteMb as number).toBeLessThan(64);
  expect(
    (animated.videoMb as number) + (animated.spriteMb as number),
  ).toBeLessThan(600);
  expect(animated.hotBuildMs as number).toBeLessThan(50);
  expect(animated.coldBuildMs as number).toBeLessThan(50);
  // Criterio reformulado en la revisión final (pregunta 24): al menos el 95 % de la app vacía.
  expect(animated.fps as number).toBeGreaterThan(
    0.95 * (base.emptyAppFps as number) - 1,
  );
});

test("world-perf: travelling through six maps keeps video memory bounded", async () => {
  test.setTimeout(240000);
  requireAssets();
  const file = await writeTravel();
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([...uncapped, `--replay=${file}`], {
      DC_PERF: "1",
    });
    const scene = launched.page.getByTestId("perf-scene");
    const steps: string[] = [];
    let previous = "";
    for (const [id] of TRAVEL) {
      await expect
        .poll(async () => (await scene.textContent()) ?? "", { timeout: 30000 })
        .toMatch(new RegExp(`mapa ${id} `));
      await expect
        .poll(async () => (await scene.textContent()) ?? "", { timeout: 30000 })
        .not.toBe(previous);
      previous = (await scene.textContent()) ?? "";
      steps.push(previous.trim());
    }
    await expectMapDrawn(launched.page);
    const pinned = steps.map((t) => num(t, /\((\d+) en uso\)/));
    const total = steps.map((t) => num(t, /vídeo (\d+) MB/));
    const gpu = await gpuMemory(launched);
    console.log(`[perf] travel ${JSON.stringify({ steps, gpu })}`);
    // Lo no retenido cabe en la caché (más una página de margen por redondeo). Desde el sprint 38
    // el techo es `display.textureMemory`, que el nivel automático sube a 512 MiB con GPU.
    const settings = (await launched.page.evaluate(() =>
      window.dc.store.get("settings"),
    )) as { display?: { textureMemory?: number } } | undefined;
    const budget = settings?.display?.textureMemory ?? 256;
    for (const [i, t] of total.entries()) {
      expect(t - (pinned[i] as number)).toBeLessThanOrEqual(budget + 16);
    }
  } finally {
    await closeApp(launched);
  }
});

/**
 * Sprint 13, T6: el mapa 10000 con `count` actores sintéticos animados (jugadores con colores y
 * accesorios y grupos de monstruos, `tools/world-review/src/synthetic.ts`) en celdas caminables.
 */
async function writeMap10000Actors(count: number): Promise<string> {
  const map = JSON.parse(
    readFileSync(resolve(repoRoot, "fixtures/maps/10000.json"), "utf8"),
  );
  const records = buildScenario(map, {
    backgroundId: 341,
    gdf: [],
    animated: 0,
  });
  const cells = decodeMapData(decryptMapData(map.mapDataHex, map.keyHex));
  const walkable: number[] = [];
  cells.forEach((c, i) => {
    if (c.active === 1 && c.movement > 1 && c.layerObject2Num === 0) {
      walkable.push(i);
    }
  });
  const spread = [
    ...walkable.filter((_, i) => i % 3 === 0),
    ...walkable.filter((_, i) => i % 3 !== 0),
  ];
  const last = records.at(-1)?.t ?? 0;
  for (const [i, line] of syntheticLines(spread, count).entries()) {
    records.push({
      t: last + 12 * (i + 1),
      dir: "in",
      s: "h1",
      ch: "game",
      line,
    });
  }
  const dir = await mkdtemp(join(tmpdir(), "dc-perf-"));
  const file = join(dir, `map-10000-actors${count}.jsonl`);
  await writeFile(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  return file;
}

test("world-perf: map 10000 with 40 animated actors", async () => {
  test.setTimeout(240000);
  requireAssets();

  let baseline: ElectronLaunched | undefined;
  let emptyAppFps = 0;
  try {
    baseline = await launchElectron(uncapped, { DC_PERF: "1" });
    await baseline.page.waitForTimeout(2000);
    emptyAppFps = (await measureFps(baseline.page)).fps;
  } finally {
    await closeApp(baseline);
  }

  const file = await writeMap10000Actors(40);
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([...uncapped, `--replay=${file}`], {
      DC_PERF: "1",
    });
    const { page } = launched;
    await expectMapDrawn(page);
    const scene = page.getByTestId("perf-scene");
    await expect
      .poll(
        async () => num((await scene.textContent()) ?? "", /(\d+) actores/),
        {
          timeout: 30000,
        },
      )
      .toBe(40);
    const text = (await scene.textContent()) ?? "";
    const { fps, samples } = await measureFps(page);
    const result = {
      emptyAppFps,
      fps,
      samples,
      scene: text.trim(),
      spritesMb: num(text, /sprites (\d+) MB/),
      tilesMb: num(text, /vídeo (\d+) MB/),
      gpu: await gpuMemory(launched),
    };
    console.log(`[perf] actors ${JSON.stringify(result)}`);
    // Criterio del sprint 13 (como el 12): al menos el 95 % de la app vacía.
    expect(fps).toBeGreaterThan(0.95 * emptyAppFps - 1);
  } finally {
    await closeApp(launched);
  }
});
