/**
 * `ReplayTransport`: implementación de C1 que reproduce registros C9 (`.jsonl`) sin red. Reglas
 * exactas en sprints/sprint-03-transporte-electron.md, T4, y docs/bridge.md. Todas las esperas
 * usan `opts.clock`.
 *
 * Cumple S1, S5 (descarta la política), S8 y S9 de docs/bridge.md; el resto de reglas del
 * transporte real (cola antiflood, plazos) no aplica: no hay red.
 */

import { type FixtureRecord, isPolicyLine } from "@dc/protocol";

import type { Clock, TimerHandle } from "../clock";
import {
  type Endpoint,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkStatus,
  MAX_SESSIONS,
  type SessionId,
  type Transport,
  TransportOpenError,
} from "../transport";

export interface ReplayOptions {
  clock: Clock;
  /** 1 = tiempos grabados; 0 = sin esperas; 2 = el doble de rápido. */
  speed?: number;
  /**
   * `true`: tras un registro `out`, no sigue hasta que el cliente haya enviado tantas líneas
   * como registros `out` lleva la sesión.
   */
  gate?: boolean;
  /** Plazo de la puerta (5000 por defecto): pasado, sigue aunque el cliente no haya enviado. */
  gateTimeoutMs?: number;
}

export interface ReplayTransport extends Transport {
  /** Líneas enviadas por el cliente, en orden. */
  readonly sent: ReadonlyArray<{ sessionId: SessionId; line: string }>;
  /** `true` si ya no quedan registros de esa sesión. */
  finished(sessionId: SessionId): boolean;
}

/** Estado de una sesión: sobrevive a `close` (el cursor se conserva). */
interface ReplaySession {
  records: FixtureRecord[];
  cursor: number;
  /** `t` del último registro procesado (0 al principio). */
  tPrev: number;
  /** Registros `out` procesados. */
  expectedOut: number;
  /** Trozos no vacíos enviados por el cliente. */
  sentCount: number;
  /** Mayor `expectedOut` que ya venció su plazo de puerta. */
  gateBypass: number;
}

interface ReplayLink {
  readonly sessionId: SessionId;
  readonly endpoint: Endpoint;
  state: "connecting" | "open";
  timer: TimerHandle | null;
  gateWaiting: boolean;
  resolve: () => void;
  reject: (error: TransportOpenError) => void;
}

export function createReplayTransport(
  records: readonly FixtureRecord[],
  opts: ReplayOptions,
): ReplayTransport {
  const { clock } = opts;
  const speed = opts.speed ?? 1;
  if (!Number.isFinite(speed) || speed < 0) {
    throw new RangeError("createReplayTransport: speed must be >= 0");
  }
  const gate = opts.gate ?? false;
  const gateTimeoutMs = opts.gateTimeoutMs ?? 5000;

  const sessions = new Map<SessionId, ReplaySession>();
  for (const record of records) {
    let session = sessions.get(record.s);
    if (session === undefined) {
      session = {
        records: [],
        cursor: 0,
        tPrev: 0,
        expectedOut: 0,
        sentCount: 0,
        gateBypass: 0,
      };
      sessions.set(record.s, session);
    }
    session.records.push(record);
  }

  const links = new Map<SessionId, ReplayLink>();
  const sent: Array<{ sessionId: SessionId; line: string }> = [];
  const lineListeners: Array<(s: SessionId, line: string) => void> = [];
  const statusListeners: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];

  function emitLine(sessionId: SessionId, line: string): void {
    for (const cb of [...lineListeners]) {
      try {
        cb(sessionId, line);
      } catch (err) {
        console.error(
          "replay: line listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  function emitStatus(
    sessionId: SessionId,
    status: LinkStatus,
    detail?: string,
  ): void {
    for (const cb of [...statusListeners]) {
      try {
        cb(sessionId, status, detail);
      } catch (err) {
        console.error(
          "replay: status listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  const isCurrent = (link: ReplayLink): boolean =>
    links.get(link.sessionId) === link;

  function clearTimer(link: ReplayLink): void {
    if (link.timer !== null) {
      clock.clearTimeout(link.timer);
      link.timer = null;
    }
    link.gateWaiting = false;
  }

  /** Procesa el registro del cursor (el llamador ya comprobó canal y esperas). */
  function consume(link: ReplayLink, session: ReplaySession): void {
    const record = session.records[session.cursor] as FixtureRecord;
    session.cursor++;
    session.tPrev = record.t;
    if (record.dir === "out") {
      session.expectedOut++;
      return;
    }
    if (isPolicyLine(record.line) || record.line === "") return;
    emitLine(link.sessionId, record.line);
  }

  /** Avanza el cursor mientras no haga falta esperar. */
  function run(link: ReplayLink): void {
    const session = sessions.get(link.sessionId);
    if (session === undefined) return;
    while (isCurrent(link) && link.timer === null) {
      const record = session.records[session.cursor];
      if (record === undefined) return; // fin: el enlace sigue abierto
      if (record.ch !== undefined && record.ch !== link.endpoint.role) return;

      if (
        gate &&
        session.sentCount < session.expectedOut &&
        session.gateBypass < session.expectedOut
      ) {
        link.gateWaiting = true;
        link.timer = clock.setTimeout(() => {
          link.timer = null;
          link.gateWaiting = false;
          session.gateBypass = session.expectedOut;
          run(link);
        }, gateTimeoutMs);
        return;
      }

      if (record.dir === "in" && speed > 0) {
        const wait = Math.max(0, (record.t - session.tPrev) / speed);
        if (wait > 0) {
          link.timer = clock.setTimeout(() => {
            link.timer = null;
            if (!isCurrent(link)) return;
            consume(link, session);
            run(link);
          }, wait);
          return;
        }
      }
      consume(link, session);
    }
  }

  function open(sessionId: SessionId, endpoint: Endpoint): Promise<void> {
    if (!isValidSessionId(sessionId) || !isValidEndpoint(endpoint)) {
      return Promise.reject(new TransportOpenError("invalid"));
    }
    if (links.has(sessionId)) {
      return Promise.reject(new TransportOpenError("busy"));
    }
    if (!sessions.has(sessionId)) {
      return Promise.reject(new TransportOpenError("refused"));
    }
    if (links.size >= MAX_SESSIONS) {
      return Promise.reject(new TransportOpenError("limit"));
    }
    return new Promise<void>((resolve, reject) => {
      const link: ReplayLink = {
        sessionId,
        endpoint: {
          host: endpoint.host,
          port: endpoint.port,
          role: endpoint.role,
        },
        state: "connecting",
        timer: null,
        gateWaiting: false,
        resolve,
        reject,
      };
      links.set(sessionId, link);
      link.timer = clock.setTimeout(() => {
        link.timer = null;
        if (!isCurrent(link)) return;
        emitStatus(sessionId, "connecting");
        if (!isCurrent(link)) return;
        link.state = "open";
        emitStatus(sessionId, "open");
        if (!isCurrent(link)) return;
        resolve();
        run(link);
      }, 0);
    });
  }

  function send(sessionId: SessionId, line: string): void {
    if (!isValidLine(line)) {
      throw new RangeError("send: invalid line (empty, too long or with NUL)");
    }
    sent.push({ sessionId, line });
    const session = sessions.get(sessionId);
    if (session === undefined) return;
    session.sentCount += line
      .split("\n")
      // El `YEQ` automático tras cada carga de mapa (sprint 29) no está en las grabaciones
      // anteriores: no cuenta para la puerta.
      .filter((chunk) => chunk !== "" && chunk !== "YEQ").length;
    const link = links.get(sessionId);
    if (link?.gateWaiting && session.sentCount >= session.expectedOut) {
      // Se reanuda en otra tarea para que `send` no entregue líneas antes de volver.
      clearTimer(link);
      link.timer = clock.setTimeout(() => {
        link.timer = null;
        run(link);
      }, 0);
    }
  }

  function close(sessionId: SessionId): void {
    const link = links.get(sessionId);
    if (link === undefined) return;
    const wasConnecting = link.state === "connecting";
    clearTimer(link);
    links.delete(sessionId);
    emitStatus(sessionId, "closed", "local");
    if (wasConnecting) link.reject(new TransportOpenError("closed"));
  }

  function subscribe<T>(list: T[], cb: T): () => void {
    list.push(cb);
    return () => {
      const index = list.indexOf(cb);
      if (index !== -1) list.splice(index, 1);
    };
  }

  return {
    open,
    send,
    close,
    onLine: (cb) => subscribe(lineListeners, cb),
    onStatus: (cb) => subscribe(statusListeners, cb),
    sent,
    finished(sessionId) {
      const session = sessions.get(sessionId);
      return session === undefined || session.cursor >= session.records.length;
    },
  };
}
