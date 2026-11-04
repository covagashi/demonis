/**
 * Arnés del bot: un `Transport` grabador (por defecto `NodeTcpTransport` real) con su `BotLog`,
 * y `close()` que cierra todas las sesiones vivas y espera sus `closed`.
 *
 * Con `DC_GATEWAY=ws://127.0.0.1:8090` (sprint 36) el transporte por defecto es el
 * `WebSocketTransport` del cliente web, a través de la pasarela, en lugar del TCP directo.
 */

import {
  type Clock,
  type SessionId,
  systemClock,
  type Transport,
} from "@dc/game-core";
import { createNodeTcpTransport } from "@dc/net-node";
import { createGatewayRoutes, createWebSocketTransport } from "@dc/net-web";

import { createJsonlSink } from "./jsonlSink";
import {
  type BotLog,
  createRecordingTransport,
  type RecordingTransport,
} from "./recordingTransport";
import { waitForStatus } from "./waitFor";

export interface BotHarnessOptions {
  /** Transporte interior; por defecto `defaultBotTransport()`. */
  transport?: Transport;
  clock?: Clock;
  /** Si se da, graba la sesión en C9 (`.jsonl`) con `anonymizeRecord`. */
  recordPath?: string;
  /** Contraseña de la cuenta: se tacha (`<REDACTED>`) en lo grabado. */
  password?: string;
}

export interface BotHarness {
  transport: RecordingTransport;
  log: BotLog;
  /** Reloj del arnés (plazos de las esperas y de los reintentos). */
  clock: Clock;
  /** Cierra todas las sesiones vivas y espera sus `closed`. */
  close(): Promise<void>;
}

const CLOSE_TIMEOUT_MS = 2000;
const ALL_SESSIONS: readonly SessionId[] = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "h8",
];

/** `WebSocketTransport` hacia `DC_GATEWAY` si está definida; si no, `NodeTcpTransport`. */
export function defaultBotTransport(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Transport {
  const gateway = env.DC_GATEWAY;
  if (gateway === undefined || gateway === "") return createNodeTcpTransport();
  const routes = createGatewayRoutes({ base: gateway });
  return createWebSocketTransport({ resolveUrl: routes.resolve });
}

export function createBotHarness(opts: BotHarnessOptions = {}): BotHarness {
  const clock = opts.clock ?? systemClock;
  const inner = opts.transport ?? defaultBotTransport();
  const sink =
    opts.recordPath === undefined
      ? undefined
      : createJsonlSink(opts.recordPath, {
          extraSecrets: opts.password === undefined ? [] : [opts.password],
        });
  const transport = createRecordingTransport(
    inner,
    sink === undefined ? { clock } : { clock, sink },
  );
  const { log } = transport;

  // Sesiones con enlace vivo (desde `connecting` hasta `closed`).
  const live = new Set<SessionId>();
  transport.onStatus((sessionId, status) => {
    if (status === "connecting") live.add(sessionId);
    else if (status === "closed") live.delete(sessionId);
  });

  return {
    transport,
    log,
    clock,
    async close() {
      const pending = [...live];
      const waits = pending.map((sessionId) => {
        const mark = log.mark();
        const wait = waitForStatus(log, sessionId, "closed", {
          since: mark,
          timeoutMs: CLOSE_TIMEOUT_MS,
          clock,
        });
        transport.close(sessionId);
        return wait;
      });
      // Enlaces aún en cola (sin `connecting`): `close` los cancela en el acto.
      for (const sessionId of ALL_SESSIONS) {
        if (!pending.includes(sessionId)) transport.close(sessionId);
      }
      await Promise.all(waits);
    },
  };
}
