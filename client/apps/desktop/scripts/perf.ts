/**
 * `pnpm perf [-- --compare] [-- --update-baseline] [-- --only <filtro>] [-- --no-build]`
 * (sprint 32, T6): construye la app, lanza el proyecto `perf` de Playwright (`e2e/perf/`) y
 * muestra la tabla de medidas con sus presupuestos.
 *
 * - Sin banderas: mide y muestra la tabla.
 * - `--compare`: además falla (código 1) si una medida supera su presupuesto (salvo que figure en
 *   `waivers` de `docs/parity/perf-baseline.json`, con su motivo) o empeora más de un 10 % frente
 *   a la línea base y más que el suelo de su medida (`budgets.ts`).
 * - `--update-baseline`: guarda las medidas y los datos de la máquina como línea base (conserva los
 *   `waivers`).
 * - `--only <filtro>`: pasa el filtro a Playwright (`-g`), por ejemplo `perf-fight-16`.
 *
 * En Linux lanza Playwright con `xvfb-run` a 1920x1080 (`DC_PERF_DISPLAY=real` usa la pantalla de la sesión).
 * `DC_PERF_UNCAPPED=1` y `DC_PERF_SECONDS=<n>` se heredan (ver `perfHarness.ts`).
 */

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type MachineInfo,
  METRICS,
  type MetricDef,
  type PerfResultFile,
} from "../e2e/perf/budgets";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, "..");
const root = resolve(appDir, "../..");
const out = resolve(process.env.DC_PERF_OUT ?? resolve(appDir, ".perf-out"));
const baselinePath = resolve(root, "docs/parity/perf-baseline.json");

/** Empeora más de esta fracción frente a la línea base: fallo de `--compare`. */
export const REGRESSION = 0.1;

export interface Baseline {
  schema: 1;
  measuredAt: string;
  machine: MachineInfo | null;
  metrics: Record<string, number>;
  /** Presupuestos que esta máquina no cumple y por qué (decide T3 o T7 si se cambian). */
  waivers: Record<string, string>;
}

export interface Verdict {
  readonly key: string;
  readonly value: number;
  readonly budget: number | null;
  readonly baseline: number | null;
  readonly status: "ok" | "over-budget" | "waived" | "regressed" | "info";
  readonly note: string;
}

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : n.toFixed(1);

/** Compara una medida con su presupuesto y su línea base (pura: la prueban los tests). */
export function judge(
  key: string,
  value: number,
  def: MetricDef,
  baseline: Baseline | null,
): Verdict {
  const budget = def.budget ?? null;
  const base = baseline?.metrics[key] ?? null;
  const worse = (a: number, b: number): number =>
    def.higherIsBetter === true ? b - a : a - b;
  if (budget !== null && value > budget) {
    const waiver = baseline?.waivers[key];
    return waiver === undefined
      ? {
          key,
          value,
          budget,
          baseline: base,
          status: "over-budget",
          note: `supera el presupuesto de ${fmt(budget)}`,
        }
      : {
          key,
          value,
          budget,
          baseline: base,
          status: "waived",
          note: `supera ${fmt(budget)}; firmado: ${waiver}`,
        };
  }
  if (def.compare && base !== null) {
    const delta = worse(value, base);
    const limit = Math.max(Math.abs(base) * REGRESSION, def.floor ?? 0);
    if (delta > limit) {
      return {
        key,
        value,
        budget,
        baseline: base,
        status: "regressed",
        note: `empeora ${fmt(delta)} frente a la línea base de ${fmt(base)} (límite ${fmt(limit)})`,
      };
    }
  }
  return {
    key,
    value,
    budget,
    baseline: base,
    status: def.compare || budget !== null ? "ok" : "info",
    note: def.compare && base === null ? "sin línea base" : "",
  };
}

export function readResults(dir: string): PerfResultFile[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "machine.json")
    .map(
      (f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as PerfResultFile,
    );
}

function readBaseline(): Baseline | null {
  if (!existsSync(baselinePath)) return null;
  return JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline;
}

function table(verdicts: readonly Verdict[]): string {
  const rows = verdicts.map((v) => {
    const unit = METRICS[v.key]?.unit ?? "";
    return `| ${v.key} | ${fmt(v.value)} ${unit} | ${v.budget === null ? "" : `${fmt(v.budget)} ${unit}`} | ${v.baseline === null ? "" : `${fmt(v.baseline)} ${unit}`} | ${v.status} | ${v.note} |`;
  });
  return [
    "| Medida | Valor | Presupuesto | Línea base | Estado | Nota |",
    "|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): number {
  const result = spawnSync(command, args, { stdio: "inherit", cwd: root, env });
  return result.status ?? 1;
}

/** Entorno sin la sesión Wayland: Electron la preferiría a la pantalla virtual de `xvfb-run`. */
export function xvfbEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const { WAYLAND_DISPLAY: _wayland, ...rest } = env;
  return { ...rest, XDG_SESSION_TYPE: "x11" };
}

function main(argv: string[]): number {
  const flags = argv.filter((a) => a !== "--");
  const compare = flags.includes("--compare");
  const update = flags.includes("--update-baseline");
  const noBuild = flags.includes("--no-build");
  const onlyAt = flags.indexOf("--only");
  const only = onlyAt === -1 ? undefined : flags[onlyAt + 1];

  if (!noBuild) {
    const code = run("pnpm", [
      "--filter",
      "@dc/desktop",
      "exec",
      "electron-vite",
      "build",
    ]);
    if (code !== 0) return code;
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  const playwright = [
    "pnpm",
    "--filter",
    "@dc/desktop",
    "exec",
    "playwright",
    "test",
    "--project=perf",
    ...(only === undefined ? [] : ["-g", only]),
  ];
  // Linux: pantalla virtual de 1920x1080 con `xvfb-run` aunque haya sesión gráfica (medida
  // reproducible y sin ventanas en el escritorio); `DC_PERF_DISPLAY=real` usa la pantalla de la sesión.
  const needsDisplay =
    process.platform === "linux" && process.env.DC_PERF_DISPLAY !== "real";
  const code = needsDisplay
    ? run("xvfb-run", ["-a", "-s", "-screen 0 1920x1080x24", ...playwright])
    : run(playwright[0] as string, playwright.slice(1));
  if (code !== 0) {
    process.stderr.write("perf: Playwright falló; no se compara.\n");
    return code;
  }

  const results = readResults(out);
  const baseline = readBaseline();
  const measured: Record<string, number> = {};
  for (const r of results) Object.assign(measured, r.metrics);
  const verdicts = Object.keys(METRICS)
    .filter((k) => measured[k] !== undefined)
    .map((k) =>
      judge(k, measured[k] as number, METRICS[k] as MetricDef, baseline),
    );
  process.stdout.write(`\n${table(verdicts)}\n`);

  if (update) {
    const machinePath = join(out, "machine.json");
    const next: Baseline = {
      schema: 1,
      measuredAt: new Date().toISOString(),
      machine: existsSync(machinePath)
        ? (JSON.parse(readFileSync(machinePath, "utf8")) as MachineInfo)
        : (baseline?.machine ?? null),
      metrics: { ...(baseline?.metrics ?? {}), ...measured },
      waivers: baseline?.waivers ?? {},
    };
    mkdirSync(dirname(baselinePath), { recursive: true });
    writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    process.stdout.write(`\nLínea base escrita en ${baselinePath}\n`);
  }
  if (!compare) return 0;
  const failed = verdicts.filter(
    (v) => v.status === "over-budget" || v.status === "regressed",
  );
  const waived = verdicts.filter((v) => v.status === "waived");
  if (waived.length > 0) {
    process.stdout.write(
      `\nperf: ${waived.length} presupuesto(s) firmados como no cumplidos: ${waived.map((v) => v.key).join(", ")}\n`,
    );
  }
  if (failed.length > 0) {
    process.stderr.write(
      `\nperf: ${failed.length} medida(s) fallan: ${failed.map((v) => `${v.key} (${v.note})`).join("; ")}\n`,
    );
    return 1;
  }
  process.stdout.write("\nperf --compare: en verde\n");
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
