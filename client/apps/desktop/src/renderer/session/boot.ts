/**
 * Arranque de la página según la query que le pasa el `main` (`apps/desktop/src/main/replayInfo.ts`).
 * Hasta las pantallas de login del sprint 15, solo el modo réplica abre una sesión: la lleva al
 * mundo con las elecciones del escenario. Las credenciales son de relleno (la réplica no las
 * compara) y solo cumplen las reglas locales del `login`.
 */

import {
  type Clock,
  createSession,
  EMPTY_LANG,
  type LangData,
  type Session,
  systemClock,
  type Transport,
} from "@dc/game-core";

export interface BootOptions {
  replay: { sessionId: string; serverId?: number; characterId?: number } | null;
  /** Panel de rendimiento (fps y tiempos de escena) aunque sea una compilación de producción. */
  perf: boolean;
  /** Reloj de la sesión congelado (ms), solo en modo réplica con capturas (`DC_TEST_CLOCK`). */
  clock?: number | null;
  /** Modo de pruebas (`NODE_ENV=test`, sprint 18): instala `window.__dcTest`. */
  test?: boolean;
  /** Estado fijo de la pantalla de recursos (capturas del sprint 31; solo con `test`). */
  assetsDemo?: string;
  /** Estado fijo del aviso de actualización (capturas del sprint 31; solo con `test`). */
  updateDemo?: string;
}

function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d{1,9}$/.test(value)) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

export function parseBootQuery(search: string): BootOptions {
  const params = new URLSearchParams(search);
  const sessionId = params.get("replay");
  const perf = params.get("perf") === "1";
  const clockText = params.get("clock");
  const clock =
    clockText !== null && /^\d{1,15}$/.test(clockText) && Number(clockText) > 0
      ? Number(clockText)
      : null;
  const demoName = (key: string): string | null => {
    const value = params.get(key);
    return value !== null && /^[A-Za-z]{1,24}$/.test(value) ? value : null;
  };
  const assetsDemo = demoName("assetsDemo");
  const updateDemo = demoName("updateDemo");
  const testMode =
    params.get("test") === "1"
      ? {
          test: true,
          ...(assetsDemo === null ? {} : { assetsDemo }),
          ...(updateDemo === null ? {} : { updateDemo }),
        }
      : {};
  if (sessionId === null || sessionId === "") {
    return { replay: null, perf, ...testMode };
  }
  const serverId = positiveInt(params.get("server"));
  const characterId = positiveInt(params.get("character"));
  return {
    perf,
    ...testMode,
    ...(clock === null ? {} : { clock }),
    replay: {
      sessionId,
      ...(serverId === undefined ? {} : { serverId }),
      ...(characterId === undefined ? {} : { characterId }),
    },
  };
}

/** Crea la sesión de la réplica y la lleva al mundo; `null` si no es modo réplica o `login` falla. */
export function bootReplaySession(
  options: BootOptions,
  transport: Transport,
  lang: LangData = EMPTY_LANG,
): Session | null {
  const replay = options.replay;
  if (replay === null) return null;
  const session = createSession({
    id: replay.sessionId,
    transport,
    lang,
    clock: sessionClock(options),
  });
  const result = session.do({
    type: "login",
    account: "replay",
    password: "replay",
    ...(replay.serverId === undefined ? {} : { serverId: replay.serverId }),
    ...(replay.characterId === undefined
      ? {}
      : { characterId: replay.characterId }),
  });
  if (!result.ok) {
    session.dispose();
    return null;
  }
  return session;
}

/**
 * Reloj de la sesión: el del sistema, o con `now()` fijo si la réplica lo pide (capturas del
 * movimiento: `startedAt` es siempre ese instante y la página mueve el reloj del mundo). Los
 * temporizadores siguen siendo reales.
 */
export function sessionClock(options: BootOptions): Clock {
  const frozen = options.clock ?? null;
  if (frozen === null) return systemClock;
  return {
    now: () => frozen,
    setTimeout: (fn, ms) => systemClock.setTimeout(fn, ms),
    clearTimeout: (h) => systemClock.clearTimeout(h),
  };
}

/**
 * Reloj con que el mundo sitúa a los actores en movimiento: el de la sesión, más el avance que
 * fije la página en `window.__dcWorldAdvance` (ms) cuando el reloj está congelado.
 */
export function worldNow(options: BootOptions): () => number {
  const frozen = options.clock ?? null;
  if (frozen === null) return () => systemClock.now();
  return () => {
    const advance = (window as unknown as { __dcWorldAdvance?: number })
      .__dcWorldAdvance;
    return frozen + (advance ?? 0);
  };
}
