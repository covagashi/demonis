/**
 * Formato de las cifras de la pantalla de recursos (sprint 31, T7): tamaños, velocidad media de los
 * últimos 10 s y tiempo restante. Funciones puras salvo por el idioma activo de `t()`.
 */

import { getLanguage, t } from "@dc/ui";

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

/** Ventana de la velocidad media (ms). */
export const SPEED_WINDOW_MS = 10_000;

function decimal(value: number): string {
  // Una cifra decimal por debajo de 10 («1,2 GB», «8,4 MB»); entero desde ahí («14 MB»).
  const digits = value < 10 ? 1 : 0;
  return new Intl.NumberFormat(getLanguage(), {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

/** «1,2 GB», «14 MB», «512 KB», «0 B». */
export function formatBytes(bytes: number): string {
  const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (n >= GB) return t("assets.unit.gb", { value: decimal(n / GB) });
  if (n >= MB) return t("assets.unit.mb", { value: decimal(n / MB) });
  if (n >= KB) return t("assets.unit.kb", { value: decimal(n / KB) });
  return t("assets.unit.b", { value: decimal(n) });
}

/** «14 MB/s». */
export function formatSpeed(bytesPerSecond: number): string {
  return t("assets.speed", { speed: formatBytes(bytesPerSecond) });
}

/** «45 s», «2 min», «1 h»; siempre redondea hacia arriba (nunca promete menos de lo que queda). */
export function formatEta(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return t("assets.eta.seconds", { count: s });
  if (s < 3600) return t("assets.eta.minutes", { count: Math.ceil(s / 60) });
  return t("assets.eta.hours", { count: Math.ceil(s / 3600) });
}

/** Recorta por la izquierda: «…/maps/0_1234.json». */
export function trimLeft(path: string, max = 56): string {
  return path.length <= max ? path : `…${path.slice(path.length - max + 1)}`;
}

export interface SpeedSample {
  at: number;
  bytes: number;
}

/**
 * Añade una muestra y descarta las de más de 10 s. Una bajada de `bytes` (nueva descarga) empieza
 * de cero.
 */
export function pushSample(
  samples: readonly SpeedSample[],
  sample: SpeedSample,
): SpeedSample[] {
  const last = samples[samples.length - 1];
  const base = last !== undefined && sample.bytes < last.bytes ? [] : samples;
  return [...base, sample].filter((s) => sample.at - s.at <= SPEED_WINDOW_MS);
}

/** Bytes por segundo de la ventana, o `null` si aún no hay dos muestras con avance. */
export function averageSpeed(samples: readonly SpeedSample[]): number | null {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (first === undefined || last === undefined) return null;
  const dt = (last.at - first.at) / 1000;
  const db = last.bytes - first.bytes;
  if (dt <= 0 || db <= 0) return null;
  return db / dt;
}

/** Bytes libres que pide la descarga (pendiente + 10 % + 200 MB, regla 4 del sprint). */
export function requiredSpace(pendingBytes: number): number {
  return Math.ceil(pendingBytes * 1.1) + 200 * MB;
}
