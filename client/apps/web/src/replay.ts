/**
 * Modo réplica en el navegador (sprint 39, T5): la réplica de un escenario, pasada por la URL para
 * las pruebas de interfaz. `?replaySrc=/ruta.jsonl` (del mismo origen) cambia la red por
 * un `ReplayTransport` con ese escenario; `replaySpeed=<n>` y `replayInteractive=1` son
 * `--replay-speed` y `--replay-interactive`. La query que ve el renderer se reescribe con
 * `rendererQuery`: `replay`, `server`, `character`, `perf`, `clock` y `test`.
 */

import {
  type Clock,
  createReplayTransport,
  type Transport,
} from "@dc/game-core";
import { type FixtureRecord, parseRecord } from "@dc/protocol";

import { rendererQuery, replayInfo } from "./replayInfo";

/** Parámetros propios de la réplica: no llegan al renderer. */
const REPLAY_PARAMS = [
  "replaySrc",
  "replaySpeed",
  "replayInteractive",
  "replayGateMs",
];
/** Los que reescribe `rendererQuery`. */
const RENDERER_PARAMS = [
  "replay",
  "server",
  "character",
  "perf",
  "clock",
  "test",
];

export interface ReplayRequest {
  src: string;
  speed: number;
  interactive: boolean;
  /**
   * Plazo de la puerta (`replayGateMs`, sprint 55): una prueba que se para a hacer capturas entre
   * dos envíos lo alarga para que la réplica no siga sin ella. `null`, el del transporte.
   */
  gateTimeoutMs: number | null;
}

/** `null` sin `replaySrc`. Solo rutas del mismo origen (`/x`, nunca `//host/x`). */
export function replayRequest(search: string): ReplayRequest | null {
  const params = new URLSearchParams(search);
  const src = params.get("replaySrc");
  if (src === null || !src.startsWith("/") || src.startsWith("//")) {
    return null;
  }
  const speedText = params.get("replaySpeed");
  const speed = speedText === null ? 1 : Number(speedText);
  return {
    src,
    speed: Number.isFinite(speed) && speed >= 0 ? speed : 1,
    interactive: params.get("replayInteractive") === "1",
    gateTimeoutMs: positiveInt(params.get("replayGateMs")),
  };
}

function positiveInt(text: string | null): number | null {
  if (text === null || !/^\d{1,7}$/.test(text)) return null;
  const value = Number(text);
  return value > 0 ? value : null;
}

/** Registros C9 de un `.jsonl`; lanza con el número de línea si alguna no vale. */
export function parseScenario(text: string): FixtureRecord[] {
  const records: FixtureRecord[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.trim() === "") continue;
    try {
      records.push(parseRecord(line));
    } catch (err) {
      throw new Error(
        `replaySrc, línea ${index + 1}: ${err instanceof Error ? err.message : "formato inválido"}`,
      );
    }
  }
  return records;
}

/** Query del renderer: la de la página sin lo de la réplica, con lo que fijaría el `main`. */
export function replayRendererSearch(
  search: string,
  records: readonly FixtureRecord[],
  interactive: boolean,
): string {
  const params = new URLSearchParams(search);
  const clockText = params.get("clock");
  const clock =
    clockText !== null && /^\d{1,15}$/.test(clockText) && Number(clockText) > 0
      ? Number(clockText)
      : null;
  const fixed = new URLSearchParams(
    rendererQuery({
      replay: interactive ? null : replayInfo(records),
      perf: params.get("perf") === "1",
      clock,
      test: params.get("test") === "1",
    }),
  );
  for (const key of [...REPLAY_PARAMS, ...RENDERER_PARAMS]) params.delete(key);
  for (const [key, value] of fixed) params.set(key, value);
  const out = params.toString();
  return out === "" ? "" : `?${out}`;
}

export interface ReplaySetup {
  transport: Transport;
  search: string;
}

/** Descarga el escenario y prepara el transporte; `null` si la página no pide réplica. */
export async function loadReplay(
  search: string,
  fetchText: (src: string) => Promise<string>,
  clock: Clock,
): Promise<ReplaySetup | null> {
  const request = replayRequest(search);
  if (request === null) return null;
  const records = parseScenario(await fetchText(request.src));
  return {
    transport: createReplayTransport(records, {
      clock,
      speed: request.speed,
      gate: request.interactive,
      ...(request.gateTimeoutMs === null
        ? {}
        : { gateTimeoutMs: request.gateTimeoutMs }),
    }),
    search: replayRendererSearch(search, records, request.interactive),
  };
}
