/**
 * Contador de `Transport.send` por sesión (sprint 19, T7): el cambio de héroe no puede mandar
 * ningún paquete (I5) y el e2e lo comprueba leyendo este contador antes y después del cambio. Solo
 * cuenta; no guarda ni registra el contenido de las líneas (pueden llevar credenciales).
 */

import type { SessionId, Transport } from "@dc/game-core";

export interface CountingTransport {
  readonly transport: Transport;
  /** Líneas mandadas por `sessionId` desde que arrancó la app. */
  count(sessionId: SessionId): number;
  /** Copia de todos los contadores. */
  counts(): Record<SessionId, number>;
}

export function countSends(inner: Transport): CountingTransport {
  const sent = new Map<SessionId, number>();
  const transport: Transport = {
    open: (sessionId, endpoint) => inner.open(sessionId, endpoint),
    send(sessionId, line) {
      inner.send(sessionId, line);
      sent.set(sessionId, (sent.get(sessionId) ?? 0) + 1);
    },
    close: (sessionId) => inner.close(sessionId),
    onLine: (cb) => inner.onLine(cb),
    onStatus: (cb) => inner.onStatus(cb),
  };
  return {
    transport,
    count: (sessionId) => sent.get(sessionId) ?? 0,
    counts: () => Object.fromEntries(sent),
  };
}
