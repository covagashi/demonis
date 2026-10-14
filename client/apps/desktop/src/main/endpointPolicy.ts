/**
 * Política de destinos permitidos (docs/ipc.md, «Destinos permitidos»). El renderer no puede
 * abrir sockets a cualquier sitio:
 * - `login`: solo los `--login-endpoint` configurados.
 * - `game`: un `--game-endpoint` configurado, o el `host:port` anunciado por la última línea
 *   `AYK<ip>:<puerto>;<ticket>` del enlace de login de esa misma sesión en los 120 s previos
 *   (`01-login/src/org/starloco/locos/login/packet/ServerSelected.java:74-79`).
 * Es la única lectura de contenido que hace el `main`.
 */

import { type Clock, type Endpoint, endpointKey } from "@dc/game-core";

import type { HostPort } from "./args";

export interface EndpointPolicy {
  allows(sessionId: string, endpoint: Endpoint): boolean;
  /** Mira una línea recibida; solo le interesan las `AYK` de enlaces `login`. */
  observe(sessionId: string, role: Endpoint["role"], line: string): void;
}

/** `AYK<ip>:<puerto>;<ticket>` (ServerSelected.java:77). */
const AYK_RE = /^AYK([^:;|]+):(\d{1,5});/;

export const ANNOUNCE_TTL_MS = 120_000;

export function createEndpointPolicy(opts: {
  loginEndpoints: readonly HostPort[];
  gameEndpoints: readonly HostPort[];
  clock: Clock;
  announceTtlMs?: number;
}): EndpointPolicy {
  const ttl = opts.announceTtlMs ?? ANNOUNCE_TTL_MS;
  const login = new Set(opts.loginEndpoints.map(endpointKey));
  const game = new Set(opts.gameEndpoints.map(endpointKey));
  const announced = new Map<string, { key: string; at: number }>();

  return {
    allows(sessionId, endpoint) {
      const key = endpointKey(endpoint);
      if (endpoint.role === "login") return login.has(key);
      if (game.has(key)) return true;
      const note = announced.get(sessionId);
      return (
        note !== undefined &&
        note.key === key &&
        opts.clock.now() - note.at <= ttl
      );
    },
    observe(sessionId, role, line) {
      if (role !== "login" || !line.startsWith("AYK")) return;
      const match = AYK_RE.exec(line);
      if (match === null) return;
      const host = match[1] as string;
      const port = Number(match[2]);
      if (port < 1 || port > 65535) return;
      announced.set(sessionId, {
        key: endpointKey({ host, port }),
        at: opts.clock.now(),
      });
    },
  };
}

/** Todo permitido: modo `--replay`, donde no hay red. */
export function createOpenPolicy(): EndpointPolicy {
  return {
    allows: () => true,
    observe: () => {},
  };
}
