/**
 * `SessionHost`: puente IPC `dc:net:*` entre el renderer y un `Transport` de backend
 * (`NodeTcpTransport` o `ReplayTransport`). Semántica en docs/ipc.md («`dc:net:*` en el
 * `main`»). Sin dependencias de Electron: el `main` le pasa un `IpcMainLike` y un destino de
 * eventos, así se prueba con dobles.
 *
 * Nunca registra el contenido de las líneas (S11).
 */

import {
  type Endpoint,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkStatus,
  type SessionId,
  type Transport,
  TransportOpenError,
  type TransportOpenErrorCode,
} from "@dc/game-core";

import { IPC, type NetEvent, type OpenResult } from "../shared/ipc";
import type { EndpointPolicy } from "./endpointPolicy";

export interface IpcMainLike {
  handle(
    channel: string,
    fn: (event: { senderId: number }, ...args: unknown[]) => unknown,
  ): void;
  on(
    channel: string,
    fn: (event: { senderId: number }, ...args: unknown[]) => void,
  ): void;
  removeHandler(channel: string): void;
  removeAllListeners(channel: string): void;
}

/** No se llama `EventTarget`: choca con el global del DOM. */
export interface NetEventTarget {
  id: number;
  send(channel: string, payload: NetEvent[]): void;
  isDestroyed(): boolean;
}

export interface SessionHost {
  /** Sesiones con enlace abierto o abriéndose (bloquea reiniciar y aplicar assets nuevos). */
  activeSessions(): number;
  /** Cierra todos los enlaces vivos (recarga, caída o cierre del renderer, salida). */
  closeAll(): void;
  /** Cierra los enlaces, se da de baja del backend y quita los manejadores IPC. */
  dispose(): void;
}

/** Códigos que se rechazan sin crear enlace (no emiten estados). */
const NO_LINK_CODES: readonly TransportOpenErrorCode[] = [
  "invalid",
  "busy",
  "limit",
];

const ALL_SESSION_IDS: readonly SessionId[] = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "h8",
];

export function createSessionHost(opts: {
  backend: Transport;
  ipc: IpcMainLike;
  target: NetEventTarget;
  policy: EndpointPolicy;
}): SessionHost {
  const { backend, ipc, target, policy } = opts;
  const roles = new Map<SessionId, Endpoint["role"]>();
  let batch: NetEvent[] = [];
  let flushScheduled = false;

  function flush(): void {
    flushScheduled = false;
    const events = batch;
    batch = [];
    if (events.length === 0 || target.isDestroyed()) return;
    try {
      target.send(IPC.netEvents, events);
    } catch (err) {
      console.error(
        "sessionHost: send to renderer failed",
        err instanceof Error ? err.name : typeof err,
      );
    }
  }

  function schedule(): void {
    if (flushScheduled) return;
    flushScheduled = true;
    queueMicrotask(flush);
  }

  const offLine = backend.onLine((sessionId, line) => {
    const role = roles.get(sessionId);
    if (role !== undefined) policy.observe(sessionId, role, line);
    const last = batch.at(-1);
    if (
      last !== undefined &&
      last.type === "lines" &&
      last.sessionId === sessionId
    ) {
      last.lines.push(line);
    } else {
      batch.push({ type: "lines", sessionId, lines: [line] });
    }
    schedule();
  });

  const offStatus = backend.onStatus(
    (sessionId, status: LinkStatus, detail?: string) => {
      if (status === "closed") roles.delete(sessionId);
      const event: NetEvent =
        detail === undefined
          ? { type: "status", sessionId, status }
          : { type: "status", sessionId, status, detail };
      batch.push(event);
      schedule();
    },
  );

  const fromWindow = (event: { senderId: number }): boolean =>
    event.senderId === target.id;

  ipc.handle(
    IPC.netOpen,
    async (event, sessionId, endpoint): Promise<OpenResult> => {
      if (!fromWindow(event)) return { ok: false, code: "forbidden" };
      if (!isValidSessionId(sessionId) || !isValidEndpoint(endpoint)) {
        return { ok: false, code: "invalid" };
      }
      const copy: Endpoint = {
        host: endpoint.host,
        port: endpoint.port,
        role: endpoint.role,
      };
      if (!policy.allows(sessionId, copy)) {
        return { ok: false, code: "forbidden" };
      }
      const previousRole = roles.get(sessionId);
      if (previousRole === undefined) roles.set(sessionId, copy.role);
      try {
        await backend.open(sessionId, copy);
        return { ok: true };
      } catch (err) {
        const code: TransportOpenErrorCode =
          err instanceof TransportOpenError ? err.code : "refused";
        if (NO_LINK_CODES.includes(code) && previousRole === undefined) {
          roles.delete(sessionId);
        }
        return { ok: false, code };
      }
    },
  );

  ipc.on(IPC.netSend, (event, sessionId, line) => {
    if (!fromWindow(event)) {
      console.error("sessionHost: send from an unknown sender ignored");
      return;
    }
    if (!isValidSessionId(sessionId) || !isValidLine(line)) {
      console.error("sessionHost: invalid send ignored");
      return;
    }
    try {
      backend.send(sessionId, line);
    } catch (err) {
      console.error(
        "sessionHost: backend send failed",
        err instanceof Error ? err.name : typeof err,
      );
    }
  });

  ipc.on(IPC.netClose, (event, sessionId) => {
    if (!fromWindow(event)) {
      console.error("sessionHost: close from an unknown sender ignored");
      return;
    }
    if (!isValidSessionId(sessionId)) {
      console.error("sessionHost: invalid close ignored");
      return;
    }
    backend.close(sessionId);
  });

  function closeAll(): void {
    for (const sessionId of ALL_SESSION_IDS) backend.close(sessionId);
  }

  return {
    closeAll,
    activeSessions: () => roles.size,
    dispose() {
      closeAll();
      offLine();
      offStatus();
      ipc.removeHandler(IPC.netOpen);
      ipc.removeAllListeners(IPC.netSend);
      ipc.removeAllListeners(IPC.netClose);
    },
  };
}
