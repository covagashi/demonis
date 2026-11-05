/**
 * Datos del modo réplica que el `main` pasa al renderer por la query de la página (sprint 12, T7).
 * El renderer no tiene pantallas de login hasta el sprint 15: en réplica abre solo la sesión del
 * escenario y la lleva al mundo con las mismas elecciones que grabó el escenario (`AX<servidor>`
 * y `AS<personaje>` de los registros `out`).
 */

import type { FixtureRecord } from "@dc/protocol";

export interface ReplayInfo {
  sessionId: string;
  serverId: number | null;
  characterId: number | null;
}

const SELECT_SERVER = /^AX(\d+)$/;
const SELECT_CHARACTER = /^AS(\d+)$/;

/** `null` si el escenario no tiene registros. */
export function replayInfo(
  records: readonly FixtureRecord[],
): ReplayInfo | null {
  const first = records[0];
  if (first === undefined) return null;
  let serverId: number | null = null;
  let characterId: number | null = null;
  for (const record of records) {
    if (record.s !== first.s || record.dir !== "out") continue;
    for (const line of record.line.split("\n")) {
      const server = SELECT_SERVER.exec(line);
      if (server?.[1] !== undefined) serverId = Number(server[1]);
      const character = SELECT_CHARACTER.exec(line);
      if (character?.[1] !== undefined) characterId = Number(character[1]);
    }
  }
  return { sessionId: first.s, serverId, characterId };
}

export interface RendererQueryInput {
  replay: ReplayInfo | null;
  /** Panel de rendimiento en una compilación de producción (`DC_PERF=1`). */
  perf: boolean;
  /**
   * Reloj de la sesión congelado en ese instante (ms), solo en modo réplica y para las capturas
   * (`DC_TEST_CLOCK`, sprint 14): el movimiento se dibuja en el instante que fije la página.
   */
  clock?: number | null;
  /**
   * Modo de pruebas (`NODE_ENV=test`, sprint 18): la página expone `window.__dcTest` (vista del
   * mundo, marcas y registro de efectos) para los tests de Playwright.
   */
  test?: boolean;
}

/** `NODE_ENV=test` en la query de la página (leído en tiempo de ejecución, no en la compilación). */
export function isTestEnv(env: {
  readonly NODE_ENV?: string | undefined;
}): boolean {
  return env.NODE_ENV === "test";
}

/** `DC_TEST_CLOCK` como entero positivo, o `null`. */
export function parseTestClock(value: string | undefined): number | null {
  if (value === undefined || !/^\d{1,15}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

/**
 * Query de la página (sin `?`); vacía si no hay nada que decir. Solo un escenario que llega a elegir
 * personaje (`AS<id>`) abre sesión por sí solo: uno de solo login (`fixtures/golden/login/ok.jsonl`)
 * se usa a mano desde `window.dc.net`, y abrirle la sesión por detrás lo dejaría `busy`.
 */
export function rendererQuery(input: RendererQueryInput): string {
  const params = new URLSearchParams();
  if (input.replay !== null && input.replay.characterId !== null) {
    params.set("replay", input.replay.sessionId);
    if (input.replay.serverId !== null) {
      params.set("server", String(input.replay.serverId));
    }
    if (input.replay.characterId !== null) {
      params.set("character", String(input.replay.characterId));
    }
  }
  if (input.perf) params.set("perf", "1");
  if (
    input.clock !== undefined &&
    input.clock !== null &&
    input.replay !== null &&
    input.replay.characterId !== null
  ) {
    params.set("clock", String(input.clock));
  }
  if (input.test === true) params.set("test", "1");
  return params.toString();
}
