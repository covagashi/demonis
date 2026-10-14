/**
 * `ElectronTransport`: la mitad renderer de C1 sobre `window.dc.net`. Hace una sola
 * suscripción al puente y reparte a varios oyentes del renderer (S10), repite las validaciones
 * síncronas y devuelve los rechazos de `open` como `TransportOpenError`.
 */

import {
  type Endpoint,
  isTransportOpenErrorCode,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkStatus,
  type SessionId,
  type Transport,
  TransportOpenError,
} from "@dc/game-core";

export function createElectronTransport(
  net: Transport = window.dc.net,
): Transport {
  const lineListeners: Array<(s: SessionId, line: string) => void> = [];
  const statusListeners: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];

  // Una sola suscripción al puente; el orden entre líneas y estados lo conserva el preload.
  net.onLine((sessionId, line) => {
    for (const cb of [...lineListeners]) {
      try {
        cb(sessionId, line);
      } catch (err) {
        console.error(
          "electronTransport: line listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  });
  net.onStatus((sessionId, status, detail) => {
    for (const cb of [...statusListeners]) {
      try {
        cb(sessionId, status, detail);
      } catch (err) {
        console.error(
          "electronTransport: status listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  });

  function subscribe<T>(list: T[], cb: T): () => void {
    list.push(cb);
    return () => {
      const index = list.indexOf(cb);
      if (index !== -1) list.splice(index, 1);
    };
  }

  return {
    async open(sessionId: SessionId, endpoint: Endpoint): Promise<void> {
      if (!isValidSessionId(sessionId) || !isValidEndpoint(endpoint)) {
        throw new TransportOpenError("invalid");
      }
      try {
        await net.open(sessionId, endpoint);
      } catch (err) {
        // `contextBridge` solo conserva `message`.
        const message = err instanceof Error ? err.message : undefined;
        throw new TransportOpenError(
          isTransportOpenErrorCode(message) ? message : "refused",
        );
      }
    },
    send(sessionId, line) {
      if (!isValidSessionId(sessionId)) {
        throw new RangeError("send: invalid session id");
      }
      if (!isValidLine(line)) {
        throw new RangeError(
          "send: invalid line (empty, too long or with NUL)",
        );
      }
      net.send(sessionId, line);
    },
    close(sessionId) {
      if (!isValidSessionId(sessionId)) return;
      net.close(sessionId);
    },
    onLine: (cb) => subscribe(lineListeners, cb),
    onStatus: (cb) => subscribe(statusListeners, cb),
  };
}
