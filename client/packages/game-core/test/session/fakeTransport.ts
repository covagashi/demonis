/**
 * `Transport` falso para los tests de la sesión: registra lo que se le pide y deja que el test
 * emita líneas y estados a mano. Por defecto `close` emite `closed` de forma síncrona (como
 * `NodeTcpTransport`, S8) y `open` emite `connecting` y `open` antes de resolver.
 *
 * Opciones para reproducir los otros transportes reales:
 * - `deferStatuses`: los estados que producen `open` y `close` no se emiten en el momento sino en
 *   `flush()`, en orden (como `ElectronTransport`, que los recibe del `main` por IPC en lotes).
 * - `holdOpens`: `open` se queda en cola sin emitir nada hasta `releaseOpens()` (como la cola
 *   antiflood de S3); `close` sobre un `open` retenido emite `closed(cancelled)` y lo rechaza
 *   con `closed` (S8).
 */

import {
  type Endpoint,
  type LinkStatus,
  type SessionId,
  type Transport,
  TransportOpenError,
  type TransportOpenErrorCode,
} from "../../src/transport";

export interface FakeTransportOptions {
  deferStatuses?: boolean;
  holdOpens?: boolean;
}

export interface FakeTransport extends Transport {
  readonly sent: Array<{ sessionId: SessionId; line: string }>;
  readonly opens: Array<{ sessionId: SessionId; endpoint: Endpoint }>;
  readonly closes: SessionId[];
  /** Sesiones con un enlace abierto o conectando (no las retenidas en cola). */
  readonly live: ReadonlySet<SessionId>;
  /** Si se da, el próximo `open` rechaza con ese código sin emitir ningún estado. */
  rejectNextOpen: TransportOpenErrorCode | null;
  emitLine(sessionId: SessionId, line: string): void;
  emitStatus(sessionId: SessionId, status: LinkStatus, detail?: string): void;
  /** Con `deferStatuses`: entrega los estados pendientes, en orden. */
  flush(): void;
  /** Con `holdOpens`: arranca los `open` retenidos (`connecting`, `open`). */
  releaseOpens(): void;
  /** Líneas enviadas por una sesión, partidas por `\n` como las ve el servidor. */
  linesOf(sessionId: SessionId): string[];
}

interface HeldOpen {
  sessionId: SessionId;
  resolve: () => void;
  reject: (err: Error) => void;
}

export function createFakeTransport(
  options: FakeTransportOptions = {},
): FakeTransport {
  const lineCbs: Array<(s: SessionId, line: string) => void> = [];
  const statusCbs: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];
  const live = new Set<SessionId>();
  const deferred: Array<[SessionId, LinkStatus, string | undefined]> = [];
  const held: HeldOpen[] = [];

  function status(sessionId: SessionId, s: LinkStatus, detail?: string): void {
    if (options.deferStatuses) deferred.push([sessionId, s, detail]);
    else fake.emitStatus(sessionId, s, detail);
  }

  function start(sessionId: SessionId): void {
    live.add(sessionId);
    status(sessionId, "connecting");
    status(sessionId, "open");
  }

  const fake: FakeTransport = {
    sent: [],
    opens: [],
    closes: [],
    live,
    rejectNextOpen: null,
    emitLine(sessionId, line) {
      for (const cb of [...lineCbs]) cb(sessionId, line);
    },
    emitStatus(sessionId, s, detail) {
      for (const cb of [...statusCbs]) cb(sessionId, s, detail);
    },
    flush() {
      while (deferred.length > 0) {
        const [sessionId, s, detail] = deferred.shift() as [
          SessionId,
          LinkStatus,
          string | undefined,
        ];
        fake.emitStatus(sessionId, s, detail);
      }
    },
    releaseOpens() {
      for (const h of held.splice(0)) {
        start(h.sessionId);
        h.resolve();
      }
    },
    linesOf(sessionId) {
      return fake.sent
        .filter((s) => s.sessionId === sessionId)
        .flatMap((s) => s.line.split("\n"));
    },
    async open(sessionId, endpoint) {
      fake.opens.push({ sessionId, endpoint });
      if (fake.rejectNextOpen !== null) {
        const code = fake.rejectNextOpen;
        fake.rejectNextOpen = null;
        throw new TransportOpenError(code);
      }
      if (options.holdOpens) {
        await new Promise<void>((resolve, reject) => {
          held.push({ sessionId, resolve, reject });
        });
        return;
      }
      start(sessionId);
    },
    send(sessionId, line) {
      fake.sent.push({ sessionId, line });
    },
    close(sessionId) {
      fake.closes.push(sessionId);
      const at = held.findIndex((h) => h.sessionId === sessionId);
      if (at !== -1) {
        const [h] = held.splice(at, 1);
        status(sessionId, "closed", "cancelled");
        h?.reject(new TransportOpenError("closed"));
        return;
      }
      if (!live.delete(sessionId)) return;
      status(sessionId, "closed", "local");
    },
    onLine(cb) {
      lineCbs.push(cb);
      return () => {
        lineCbs.splice(lineCbs.indexOf(cb), 1);
      };
    },
    onStatus(cb) {
      statusCbs.push(cb);
      return () => {
        statusCbs.splice(statusCbs.indexOf(cb), 1);
      };
    },
  };
  return fake;
}
