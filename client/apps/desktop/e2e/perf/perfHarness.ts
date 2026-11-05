/**
 * Ayudas del banco de rendimiento (sprint 32, T6): ventana a 1920x1080, muestreador de
 * fotogramas por `requestAnimationFrame`, métricas de procesos de la app (`app.getAppMetrics`),
 * datos de la máquina y escritura de resultados en `DC_PERF_OUT` (por defecto
 * `apps/desktop/.perf-out/`, fuera de git).
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, release, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, type Page } from "@playwright/test";

import type { ElectronLaunched } from "../harness";
import { type MachineInfo, type PerfResultFile, percentile } from "./budgets";

const here = dirname(fileURLToPath(import.meta.url));

export const PERF_OUT = resolve(
  process.env.DC_PERF_OUT ?? resolve(here, "../../.perf-out"),
);

/** Segundos de medida por escenario (`DC_PERF_SECONDS`, por defecto 60). */
export const MEASURE_SECONDS = Number(process.env.DC_PERF_SECONDS ?? "60");

/**
 * `DC_PERF_UNCAPPED=1` quita el límite de fotogramas y la sincronía vertical de Chromium: mide
 * lo que tarda cada fotograma en lugar de lo que deja pasar la pantalla. Por defecto (línea base)
 * va con los límites normales de la app.
 */
export const UNCAPPED_ARGS =
  process.env.DC_PERF_UNCAPPED === "1"
    ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"]
    : [];

/** Ventana de contenido de 1920x1080 (reintenta: el gestor de ventanas tarda en aplicarlo). */
export async function size1080(launched: ElectronLaunched): Promise<void> {
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1920, 1080);
    });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1920, 1080]);
  }).toPass({ timeout: 15000 });
}

interface Sampler {
  deltas: number[];
  last: number;
  on: boolean;
}

declare global {
  interface Window {
    __perfSampler?: Sampler;
  }
}

/** Instala el muestreador (una sola vez por página). */
export async function installSampler(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (window.__perfSampler !== undefined) return;
    const sampler: Sampler = { deltas: [], last: 0, on: false };
    const step = (now: number): void => {
      if (sampler.on) {
        if (sampler.last > 0) sampler.deltas.push(now - sampler.last);
        sampler.last = now;
      }
      requestAnimationFrame(step);
    };
    window.__perfSampler = sampler;
    requestAnimationFrame(step);
  });
}

export async function startSampling(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = window.__perfSampler;
    if (s === undefined) throw new Error("sin muestreador");
    s.deltas = [];
    s.last = 0;
    s.on = true;
  });
}

export async function stopSampling(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const s = window.__perfSampler;
    if (s === undefined) return [];
    s.on = false;
    return s.deltas;
  });
}

export interface ProcessSample {
  readonly at: number;
  readonly cpuPct: number;
  readonly memMb: number;
  readonly byType: Readonly<Record<string, { cpu: number; mb: number }>>;
}

/** CPU (suma de procesos, `percentCPUUsage`) y memoria (`workingSetSize`, KB) de la app. */
export async function sampleProcesses(
  launched: ElectronLaunched,
): Promise<ProcessSample> {
  const raw = await launched.app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({
      type: m.type,
      cpu: m.cpu.percentCPUUsage,
      kb: m.memory.workingSetSize,
    })),
  );
  const byType: Record<string, { cpu: number; mb: number }> = {};
  let cpu = 0;
  let kb = 0;
  for (const m of raw) {
    cpu += m.cpu;
    kb += m.kb;
    const entry = byType[m.type] ?? { cpu: 0, mb: 0 };
    entry.cpu += m.cpu;
    entry.mb += m.kb / 1024;
    byType[m.type] = entry;
  }
  return { at: Date.now(), cpuPct: cpu, memMb: kb / 1024, byType };
}

export interface FrameSummary {
  readonly metrics: Record<string, number>;
  readonly extra: Record<string, unknown>;
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Mide `seconds` s de fotogramas y toma una muestra de procesos cada 5 s (la primera se descarta
 * para la CPU: `percentCPUUsage` da 0 en la primera llamada). Ejecuta `during(elapsedMs)` cada
 * ciclo para que un escenario haga cosas mientras se mide.
 */
export async function measureFrames(
  launched: ElectronLaunched,
  seconds = MEASURE_SECONDS,
  during?: (elapsedMs: number) => Promise<void>,
): Promise<FrameSummary> {
  const { page } = launched;
  await installSampler(page);
  await sampleProcesses(launched);
  await startSampling(page);
  const start = Date.now();
  const samples: ProcessSample[] = [];
  let nextSample = 5000;
  while (Date.now() - start < seconds * 1000) {
    const elapsed = Date.now() - start;
    if (during !== undefined) await during(elapsed);
    if (elapsed >= nextSample) {
      samples.push(await sampleProcesses(launched));
      nextSample += 5000;
    }
    await page.waitForTimeout(250);
  }
  const deltas = await stopSampling(page);
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((a, b) => a + b, 0);
  const cpuAvg =
    samples.length === 0
      ? 0
      : samples.reduce((a, s) => a + s.cpuPct, 0) / samples.length;
  const memPeak = samples.reduce((a, s) => Math.max(a, s.memMb), 0);
  const last = samples.at(-1);
  return {
    metrics: {
      frameP50Ms: r1(percentile(sorted, 50)),
      frameP95Ms: r1(percentile(sorted, 95)),
      frameP99Ms: r1(percentile(sorted, 99)),
      frameMaxMs: r1(sorted.at(-1) ?? 0),
      longFrames: deltas.filter((d) => d > 33.4).length,
      fps: r1(total === 0 ? 0 : (deltas.length * 1000) / total),
      cpuAvgPct: r1(cpuAvg),
      memMb: Math.round(memPeak),
    },
    extra: {
      frames: deltas.length,
      seconds,
      uncapped: UNCAPPED_ARGS.length > 0,
      processes: last?.byType ?? {},
    },
  };
}

export function writeResult(file: PerfResultFile): void {
  mkdirSync(PERF_OUT, { recursive: true });
  writeFileSync(
    join(PERF_OUT, `${file.name}.json`),
    `${JSON.stringify(file, null, 2)}\n`,
    "utf8",
  );
}

function osName(): string {
  try {
    const text = readFileSync("/etc/os-release", "utf8");
    return /^PRETTY_NAME="?([^"\n]+)"?/m.exec(text)?.[1] ?? process.platform;
  } catch {
    return process.platform;
  }
}

/** Datos de la máquina para `performance.md` y la línea base. */
export async function machineInfo(
  launched: ElectronLaunched,
): Promise<MachineInfo> {
  const gpu = await launched.app.evaluate(async ({ app }) => {
    const info = (await app.getGPUInfo("basic")) as {
      gpuDevice?: Array<{ vendorId: number; deviceId: number }>;
      auxAttributes?: { glImplementationParts?: string };
    };
    const dev = info.gpuDevice?.[0];
    const f = app.getGPUFeatureStatus();
    return {
      id:
        dev === undefined
          ? "desconocida"
          : `vendor 0x${dev.vendorId.toString(16)} device 0x${dev.deviceId.toString(16)}`,
      gl: `${info.auxAttributes?.glImplementationParts ?? "desconocido"}; webgl=${f.webgl}; compositing=${f.gpu_compositing}; raster=${f.rasterization}`,
      electron: process.versions.electron ?? "",
      chrome: process.versions.chrome ?? "",
    };
  });
  const screen = await launched.page.evaluate(
    () => `${window.screen.width}x${window.screen.height}`,
  );
  return {
    cpu: cpus()[0]?.model.trim() ?? "desconocida",
    cores: cpus().length,
    ramGb: Math.round(totalmem() / 2 ** 30),
    os: osName(),
    kernel: release(),
    gpu: gpu.id,
    glRenderer: gpu.gl,
    electron: gpu.electron,
    chrome: gpu.chrome,
    display: process.env.DISPLAY ?? "(sin DISPLAY)",
    screen,
  };
}

export function writeMachine(info: MachineInfo): void {
  mkdirSync(PERF_OUT, { recursive: true });
  writeFileSync(
    join(PERF_OUT, "machine.json"),
    `${JSON.stringify(info, null, 2)}\n`,
    "utf8",
  );
}
