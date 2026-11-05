/**
 * Contadores de protocolo del modo de pruebas (sprint 32, T6): cuántos paquetes `unknown` y
 * `malformed` ve cada sesión y qué cambios de estado de enlace hubo. Los lee la prueba de
 * resistencia (`tools/bot/e2e/soak.e2e.ts`) por `window.__dcProtocol`; solo se instala con
 * `NODE_ENV=test`. Guarda como mucho 200 ejemplos de cada cosa y nunca el contenido de las líneas
 * `out` (pueden llevar credenciales): lo observado es entrante.
 */

import type { LinkStatus, SessionId, Transport } from "@dc/game-core";
import type { ServerPacket } from "@dc/protocol";

const MAX_SAMPLES = 200;

export interface ProtocolSample {
  readonly sessionId: SessionId;
  readonly line: string;
  readonly prefix?: string;
  readonly error?: string;
}

export interface LinkEvent {
  readonly sessionId: SessionId;
  readonly status: LinkStatus;
  readonly detail?: string;
  /** `performance.now()` de la página. */
  readonly at: number;
}

export interface PrefixCount {
  readonly prefix: string;
  readonly count: number;
  /** Primera línea vista (recortada a 160 caracteres). */
  readonly sample: string;
}

export interface ProtocolStatsSnapshot {
  readonly packets: number;
  /** `unknown` por prefijo de letras (hasta 4), de más a menos frecuente. */
  readonly unknownByPrefix: readonly PrefixCount[];
  readonly unknown: readonly ProtocolSample[];
  readonly unknownCount: number;
  /** `unknown` que empiezan por un prefijo excluido (`exclude`); no entran en `unknownCount`. */
  readonly excludedCount: number;
  readonly malformed: readonly ProtocolSample[];
  readonly malformedCount: number;
  readonly links: readonly LinkEvent[];
}

export interface ProtocolStats {
  /** Para `createSession({ observePacket })`. */
  observePacket(
    sessionId: SessionId,
  ): (packet: ServerPacket, line: string) => void;
  /** Envuelve el transporte para ver los cambios de estado del enlace. */
  tap(inner: Transport): Transport;
  /** Prefijos de líneas `unknown` que no cuentan (exclusiones firmadas); sustituye a la lista anterior. */
  exclude(prefixes: readonly string[]): void;
  snapshot(): ProtocolStatsSnapshot;
}

export function createProtocolStats(): ProtocolStats {
  let packets = 0;
  let unknownCount = 0;
  let excludedCount = 0;
  let excluded: readonly string[] = [];
  let malformedCount = 0;
  const unknown: ProtocolSample[] = [];
  const malformed: ProtocolSample[] = [];
  const links: LinkEvent[] = [];
  const byPrefix = new Map<string, { count: number; sample: string }>();
  return {
    observePacket: (sessionId) => (packet, line) => {
      packets += 1;
      if (packet.kind === "unknown") {
        if (excluded.some((p) => line.startsWith(p))) {
          excludedCount += 1;
          return;
        }
        unknownCount += 1;
        const prefix = /^[A-Za-z]{1,4}/.exec(line)?.[0] ?? line.slice(0, 2);
        const seen = byPrefix.get(prefix);
        if (seen === undefined) {
          byPrefix.set(prefix, { count: 1, sample: line.slice(0, 160) });
        } else {
          seen.count += 1;
        }
        if (unknown.length < MAX_SAMPLES) {
          unknown.push({ sessionId, line: line.slice(0, 200) });
        }
      } else if (packet.kind === "malformed") {
        malformedCount += 1;
        if (malformed.length < MAX_SAMPLES) {
          malformed.push({
            sessionId,
            line,
            prefix: packet.prefix,
            error: packet.error,
          });
        }
      }
    },
    tap: (inner) => ({
      open: (sessionId, endpoint) => inner.open(sessionId, endpoint),
      send: (sessionId, line) => inner.send(sessionId, line),
      close: (sessionId) => inner.close(sessionId),
      onLine: (cb) => inner.onLine(cb),
      onStatus: (cb) =>
        inner.onStatus((sessionId, status, detail) => {
          if (links.length < MAX_SAMPLES * 5) {
            links.push({
              sessionId,
              status,
              ...(detail === undefined ? {} : { detail }),
              at: performance.now(),
            });
          }
          cb(sessionId, status, detail);
        }),
    }),
    exclude: (prefixes) => {
      excluded = [...prefixes];
    },
    snapshot: () => ({
      packets,
      excludedCount,
      unknownByPrefix: [...byPrefix.entries()]
        .map(([prefix, v]) => ({ prefix, ...v }))
        .sort((a, b) => b.count - a.count),
      unknown: [...unknown],
      unknownCount,
      malformed: [...malformed],
      malformedCount,
      links: [...links],
    }),
  };
}

declare global {
  interface Window {
    __dcProtocol?: ProtocolStats;
  }
}
