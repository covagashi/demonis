/**
 * Arranque de la página según la query que le pasa el `main` (`apps/desktop/src/main/replayInfo.ts`).
 * Hasta las pantallas de login del sprint 15, solo el modo réplica abre una sesión: la lleva al
 * mundo con las elecciones del escenario. Las credenciales son de relleno (la réplica no las
 * compara) y solo cumplen las reglas locales del `login`.
 */

import {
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
  if (sessionId === null || sessionId === "") return { replay: null, perf };
  const serverId = positiveInt(params.get("server"));
  const characterId = positiveInt(params.get("character"));
  return {
    perf,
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
    clock: systemClock,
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
