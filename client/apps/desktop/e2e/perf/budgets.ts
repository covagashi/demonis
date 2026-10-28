/**
 * Presupuestos y definición de las medidas del banco de rendimiento (sprint 32, T6; A §9.10 y
 * pregunta 2 del sprint). Los leen los specs de `e2e/perf/` (que escriben una medida por clave) y
 * `scripts/perf.ts` (que compara con `docs/parity/perf-baseline.json`). Los valores del sprint no se
 * cambian aquí: los ajusta T3 o T7 con la primera medida en la máquina de referencia.
 */

export type MetricUnit = "ms" | "mb" | "fps" | "pct" | "n";

export interface MetricDef {
  readonly unit: MetricUnit;
  /** Más alto es mejor (fps); el resto, más bajo es mejor. */
  readonly higherIsBetter?: boolean;
  /** Tope del sprint, en la unidad de la medida. */
  readonly budget?: number;
  /** `--compare` solo falla por empeorar un 10 % si la diferencia absoluta supera este suelo. */
  readonly floor?: number;
  /** Entra en la comparación con la línea base (`false`: solo informativa). */
  readonly compare: boolean;
}

const frame = (budget?: number): Record<string, MetricDef> => ({
  frameP50Ms: { unit: "ms", floor: 1, compare: true },
  frameP95Ms: {
    unit: "ms",
    floor: 1,
    compare: true,
    ...(budget === undefined ? {} : { budget }),
  },
  frameP99Ms: { unit: "ms", floor: 2, compare: true },
  frameMaxMs: { unit: "ms", compare: false },
  longFrames: { unit: "n", compare: false },
  fps: { unit: "fps", higherIsBetter: true, compare: false },
  cpuAvgPct: { unit: "pct", floor: 10, compare: true },
  memMb: { unit: "mb", floor: 25, compare: true },
});

/** Escenario `perf-*` de la réplica, con su prefijo de clave. */
export const SCENARIOS = [
  "perf-map-busy",
  "perf-fight-16",
  "perf-map-20",
  "perf-heroes-8",
] as const;

export type ScenarioName = (typeof SCENARIOS)[number];

export const METRICS: Readonly<Record<string, MetricDef>> = Object.freeze({
  ...Object.fromEntries(
    Object.entries(frame(16.7)).map(([k, v]) => [`perf-map-busy.${k}`, v]),
  ),
  ...Object.fromEntries(
    Object.entries(frame(20)).map(([k, v]) => [`perf-fight-16.${k}`, v]),
  ),
  ...Object.fromEntries(
    Object.entries(frame()).map(([k, v]) => [`perf-map-20.${k}`, v]),
  ),
  ...Object.fromEntries(
    Object.entries(frame(20)).map(([k, v]) => [`perf-heroes-8.${k}`, v]),
  ),
  // Con 8 sesiones el tope es de memoria total (1,5 GB = 1536 MB), no de la escena.
  "perf-heroes-8.memMb": {
    unit: "mb",
    budget: 1536,
    floor: 25,
    compare: true,
  },
  "perf-heroes-8.switchMaxMs": {
    unit: "ms",
    budget: 150,
    floor: 20,
    compare: true,
  },
  "perf-heroes-8.switchMedianMs": { unit: "ms", compare: false },
  "startup.coldStartMs": {
    unit: "ms",
    budget: 3000,
    floor: 100,
    compare: true,
  },
  "startup.coldStartMaxMs": { unit: "ms", compare: false },
  "mapChange.p95Ms": { unit: "ms", budget: 250, floor: 25, compare: true },
  "mapChange.medianMs": { unit: "ms", compare: false },
  "mapChange.maxMs": { unit: "ms", compare: false },
});

export type MetricKey = keyof typeof METRICS & string;

export interface PerfResultFile {
  /** Nombre de la prueba (`perf-map-busy`, `startup`, `mapChange`...). */
  readonly name: string;
  readonly measuredAt: string;
  readonly metrics: Readonly<Record<string, number>>;
  /** Datos extra sin comparar (desglose por proceso, muestras...). */
  readonly extra: Readonly<Record<string, unknown>>;
}

export interface MachineInfo {
  readonly cpu: string;
  readonly cores: number;
  readonly ramGb: number;
  readonly os: string;
  readonly kernel: string;
  readonly gpu: string;
  readonly glRenderer: string;
  readonly electron: string;
  readonly chrome: string;
  readonly display: string;
  readonly screen: string;
}

export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[index] as number;
}
